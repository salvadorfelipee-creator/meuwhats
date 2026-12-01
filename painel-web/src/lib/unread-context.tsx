import * as React from "react"
import { api, conversaSemRespostaHaMuitoTempo } from "@/lib/api"
import { useChannel } from "@/lib/channel-context"

// Mesma lógica do painel.html antigo (verificarNovasMensagens): 1 fetch na caixa unificada
// cobre todos os canais de uma vez, comparando o último "last_message_at" já visto por
// conversa com o que voltou agora — mensagem de entrada mais nova conta como não lida.
//
// Rastreamento é por CONVERSA (chId|phone), não só por canal — antes disso, "olhandoAgora"
// só comparava o canal aberto (ex. Felizcred principal), então uma mensagem nova de um
// contato diferente do que estava selecionado no momento não disparava som/notificação nem
// ficava marcada em lugar nenhum, mesmo com a aba sem foco. unreadChannels (usado no dot do
// trocador de canal) agora é derivado daqui.
type UnreadContextValue = {
  unreadChannels: Set<string>
  unreadConversations: Set<string>
  // Conversa não lida há 30min+ sem NENHUMA resposta (bot ou humano) — universal, não depende
  // de quem está logado nem de etapa/Responsável (ver conversaSemRespostaHaMuitoTempo em api.ts).
  overdueConversations: Set<string>
  hasAnyUnread: boolean
  alerts: InboxAlert[]
  markSeen: (channelId: string) => void
  markConversationSeen: (channelId: string, phone: string) => void
  setActiveConversation: (channelId: string | null, phone: string | null) => void
  notifPermission: NotificationPermission | "unsupported"
  requestNotifPermission: () => void
  // Clique numa notificação do navegador pede pra abrir uma conversa específica, mesmo que
  // outro canal esteja aberto no momento — ChatsPage observa isso e troca de canal + seleciona
  // o contato certo (ver limparAlvoAbrir, chamado depois de aplicar).
  alvoAbrir: { channelId: string; phone: string } | null
  limparAlvoAbrir: () => void
  // Pra qualquer tela (ex. Pipeline) pedir "abre essa conversa" sem precisar saber como o
  // ChatsPage funciona por dentro — mesmo mecanismo de alvoAbrir que o clique em notificação já
  // usa, só exposto como função pública também.
  abrirConversa: (channelId: string, phone: string) => void
}

export type InboxAlert = {
  key: string
  channelId: string
  conversationId: string
  channelLabel: string
  channelKind: "whatsapp" | "instagram" | "site"
  name: string
  body: string
  timestamp: number
  urgent: boolean
}

function chaveConversa(channelId: string, phone: string) {
  return `${channelId}|${phone}`
}

const UnreadContext = React.createContext<UnreadContextValue | null>(null)

// Navegadores só deixam tocar áudio depois de algum clique do usuário na página (autoplay
// policy). Por isso destravamos o AudioContext no primeiro clique em qualquer lugar, e não
// esperamos só o clique num eventual botão de notificações.
let audioCtx: AudioContext | null = null
function obterAudioCtx(): AudioContext | null {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!audioCtx) audioCtx = new Ctx()
  if (audioCtx.state === "suspended") audioCtx.resume()
  return audioCtx
}
if (typeof document !== "undefined") {
  document.addEventListener("click", () => obterAudioCtx(), { once: true })
}

function tocarSomNotificacao() {
  const ctx = obterAudioCtx()
  if (!ctx) return
  const agora = ctx.currentTime
  ;[880, 1320].forEach((freq, i) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = "sine"
    osc.frequency.value = freq
    const inicio = agora + i * 0.12
    gain.gain.setValueAtTime(0, inicio)
    gain.gain.linearRampToValueAtTime(0.25, inicio + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, inicio + 0.25)
    osc.connect(gain).connect(ctx.destination)
    osc.start(inicio)
    osc.stop(inicio + 0.26)
  })
}

export function UnreadProvider({ children }: { children: React.ReactNode }) {
  const { setCurrent, channels } = useChannel()
  const [unreadConversations, setUnreadConversations] = React.useState<Set<string>>(new Set())
  const [overdueConversations, setOverdueConversations] = React.useState<Set<string>>(new Set())
  const [alerts, setAlerts] = React.useState<InboxAlert[]>([])
  const [alvoAbrir, setAlvoAbrir] = React.useState<{ channelId: string; phone: string } | null>(null)
  const limparAlvoAbrir = React.useCallback(() => setAlvoAbrir(null), [])
  const abrirConversa = React.useCallback(
    (channelId: string, phone: string) => setAlvoAbrir({ channelId, phone }),
    [],
  )
  const [notifPermission, setNotifPermission] = React.useState<NotificationPermission | "unsupported">(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  )

  // A conversa REALMENTE aberta agora (canal + contato específico), não só o canal — é contra
  // isso que decidimos se uma mensagem nova precisa alertar ou não.
  const activeRef = React.useRef<{ channelId: string | null; phone: string | null }>({ channelId: null, phone: null })
  const unreadConversationsRef = React.useRef(unreadConversations)
  unreadConversationsRef.current = unreadConversations
  const overdueConversationsRef = React.useRef(overdueConversations)
  overdueConversationsRef.current = overdueConversations
  const channelsRef = React.useRef(channels)
  channelsRef.current = channels

  const firstCheckRef = React.useRef(false)

  const requestNotifPermission = React.useCallback(() => {
    if (typeof Notification === "undefined") return
    Notification.requestPermission().then(setNotifPermission)
  }, [])

  const setActiveConversation = React.useCallback((channelId: string | null, phone: string | null) => {
    activeRef.current = { channelId, phone }
  }, [])

  React.useEffect(() => {
    let cancelled = false

    async function tick() {
      let lista
      let siteLista
      try {
        ;[lista, siteLista] = await Promise.all([api.inbox(), api.siteChatConversas()])
      } catch {
        return
      }
      if (cancelled) return

      // Verdade vem do servidor agora (nao_lida = last_inbound_at > last_read_at, ver
      // db.js/listConversations) — não mais "a última mensagem é de entrada", que sumia
      // assim que o fluxo automático respondia sozinho logo depois do cliente.
      const next = new Set<string>()
      const nextOverdue = new Set<string>()
      const nextAlerts: InboxAlert[] = []
      const recemNaoLidas: typeof lista = []
      const recemAtrasadas: typeof lista = []
      for (const c of lista) {
        if (!c.nao_lida) continue
        const chId = c.business_number_id
        const chave = chaveConversa(chId, c.phone)
        next.add(chave)
        const canal = channelsRef.current.find((ch) => ch.id === chId)
        const atrasada = conversaSemRespostaHaMuitoTempo(c)
        nextAlerts.push({
          key: chave,
          channelId: chId,
          conversationId: c.phone,
          channelLabel: canal?.label || chId,
          channelKind: c.channel === "instagram" ? "instagram" : "whatsapp",
          name: c.name || c.phone,
          body: c.last_body || "Nova mensagem",
          timestamp: Number(c.last_message_at || c.last_inbound_at || Date.now()),
          urgent: atrasada,
        })
        if (firstCheckRef.current && !unreadConversationsRef.current.has(chave)) recemNaoLidas.push(c)
        if (atrasada) {
          nextOverdue.add(chave)
          if (firstCheckRef.current && !overdueConversationsRef.current.has(chave)) recemAtrasadas.push(c)
        }
      }
      const recemSite = []
      for (const c of siteLista) {
        if (!c.unread || c.status === "closed") continue
        const chave = chaveConversa("site", c.id)
        next.add(chave)
        nextAlerts.push({
          key: chave,
          channelId: "site",
          conversationId: c.id,
          channelLabel: "Site FelizCred",
          channelKind: "site",
          name: c.name || "Visitante do site",
          body: c.last_message || (c.produto_tag ? `Interesse: ${c.produto_tag}` : "Nova mensagem pelo site"),
          timestamp: Number(c.updated_at || c.last_visitor_at || Date.now()),
          urgent: c.human_intent_stage === "requested",
        })
        // A única mensagem é a linha automática do botão de produto ("Tenho interesse em: ..."): fica na lista,
        // mas não toca som nem abre aviso, pois a pessoa ainda não escreveu nada.
        const soAbertura = /^Tenho interesse em:/.test(String(c.last_message || ""))
        if (firstCheckRef.current && !unreadConversationsRef.current.has(chave) && !soAbertura) recemSite.push(c)
      }
      firstCheckRef.current = true

      let tocouSom = false
      for (const c of recemNaoLidas) {
        const chId = c.business_number_id
        const chave = chaveConversa(chId, c.phone)
        // Segunda trava contra a janela de corrida entre os polls: se a conversa está aberta
        // com a aba em foco AGORA, o próximo poll de mensagens já vai marcar como lida no
        // servidor (ver GET .../messages) — não precisa alertar por algo que a pessoa já viu.
        const olhandoAgora = activeRef.current.channelId === chId && activeRef.current.phone === c.phone && document.hasFocus()
        if (olhandoAgora) continue
        if (!tocouSom) {
          tocarSomNotificacao()
          tocouSom = true
        }
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          const canal = channelsRef.current.find((ch) => ch.id === chId)
          const notif = new Notification(`${canal?.label || chId} · ${c.name || c.phone}`, {
            body: c.last_body || "Nova mensagem",
            tag: `inbox-${chave}`,
          })
          notif.onclick = () => {
            window.focus()
            if (canal) setCurrent(canal)
            setAlvoAbrir({ channelId: chId, phone: c.phone })
          }
        }
      }

      for (const c of recemSite) {
        const chave = chaveConversa("site", c.id)
        const olhandoAgora = activeRef.current.channelId === "site" && activeRef.current.phone === c.id && document.hasFocus()
        if (olhandoAgora) continue
        if (!tocouSom) { tocarSomNotificacao(); tocouSom = true }
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          const canal = channelsRef.current.find((ch) => ch.id === "site")
          const notif = new Notification(`Site FelizCred · ${c.name}`, {
            body: c.last_message || "Nova mensagem pelo site",
            tag: `inbox-${chave}`,
          })
          notif.onclick = () => {
            window.focus()
            if (canal) setCurrent(canal)
            setAlvoAbrir({ channelId: "site", phone: c.id })
          }
        }
      }

      // Alerta universal de "sem resposta há 30min+" — independente de etapa/status/quem está
      // logado. Dispara só na TRANSIÇÃO pra atrasada (não a cada poll de 5s), com som +
      // notificação própria (tag separada da de "nova mensagem" acima, pra não colidir/substituir
      // uma pela outra no navegador).
      for (const c of recemAtrasadas) {
        const chId = c.business_number_id
        const chave = chaveConversa(chId, c.phone)
        const olhandoAgora = activeRef.current.channelId === chId && activeRef.current.phone === c.phone && document.hasFocus()
        if (olhandoAgora) continue
        if (!tocouSom) {
          tocarSomNotificacao()
          tocouSom = true
        }
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          const canal = channelsRef.current.find((ch) => ch.id === chId)
          const notif = new Notification(`⚠️ Sem resposta há 30min+ · ${canal?.label || chId}`, {
            body: `${c.name || c.phone}: ${c.last_body || "mensagem sem resposta"}`,
            tag: `overdue-${chave}`,
          })
          notif.onclick = () => {
            window.focus()
            if (canal) setCurrent(canal)
            setAlvoAbrir({ channelId: chId, phone: c.phone })
          }
        }
      }

      setUnreadConversations((prev) => {
        if (prev.size === next.size && [...prev].every((k) => next.has(k))) return prev
        return next
      })
      setOverdueConversations((prev) => {
        if (prev.size === nextOverdue.size && [...prev].every((k) => nextOverdue.has(k))) return prev
        return nextOverdue
      })
      nextAlerts.sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.timestamp - a.timestamp)
      setAlerts((prev) => {
        if (prev.length === nextAlerts.length && prev.every((item, index) => item.key === nextAlerts[index]?.key && item.timestamp === nextAlerts[index]?.timestamp && item.urgent === nextAlerts[index]?.urgent)) return prev
        return nextAlerts
      })
    }

    tick()
    const id = setInterval(tick, 5000)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [setCurrent])

  const markSeen = React.useCallback((channelId: string) => {
    setUnreadConversations((prev) => {
      let mudou = false
      const next = new Set(prev)
      for (const chave of prev) {
        if (chave.startsWith(`${channelId}|`)) {
          next.delete(chave)
          mudou = true
        }
      }
      return mudou ? next : prev
    })
    setOverdueConversations((prev) => {
      let mudou = false
      const next = new Set(prev)
      for (const chave of prev) {
        if (chave.startsWith(`${channelId}|`)) {
          next.delete(chave)
          mudou = true
        }
      }
      return mudou ? next : prev
    })
    setAlerts((prev) => prev.filter((alert) => alert.channelId !== channelId))
  }, [])

  const markConversationSeen = React.useCallback((channelId: string, phone: string) => {
    const chave = chaveConversa(channelId, phone)
    setUnreadConversations((prev) => {
      if (!prev.has(chave)) return prev
      const next = new Set(prev)
      next.delete(chave)
      return next
    })
    setOverdueConversations((prev) => {
      if (!prev.has(chave)) return prev
      const next = new Set(prev)
      next.delete(chave)
      return next
    })
    setAlerts((prev) => prev.filter((alert) => alert.key !== chave))
  }, [])

  const unreadChannels = React.useMemo(() => {
    const set = new Set<string>()
    for (const chave of unreadConversations) set.add(chave.slice(0, chave.lastIndexOf("|")))
    return set
  }, [unreadConversations])

  const value = React.useMemo(
    () => ({
      unreadChannels,
      unreadConversations,
      overdueConversations,
      hasAnyUnread: unreadConversations.size > 0,
      alerts,
      markSeen,
      markConversationSeen,
      setActiveConversation,
      notifPermission,
      requestNotifPermission,
      alvoAbrir,
      limparAlvoAbrir,
      abrirConversa,
    }),
    [
      unreadChannels,
      unreadConversations,
      overdueConversations,
      alerts,
      markSeen,
      markConversationSeen,
      setActiveConversation,
      notifPermission,
      requestNotifPermission,
      alvoAbrir,
      limparAlvoAbrir,
      abrirConversa,
    ],
  )

  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>
}

export function useUnread() {
  const ctx = React.useContext(UnreadContext)
  if (!ctx) throw new Error("useUnread must be used within UnreadProvider")
  return ctx
}

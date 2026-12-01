# 01/12/2026: o dono cola a chave do Instagram da Nexus; confere a conta, grava no Render
# (INSTAGRAM_NEXUS_ACCESS_TOKEN), liga o recebimento (webhook) e pede o deploy. A chave não é impressa nem salva em disco.
import json
import re
import tkinter as tk
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

CONTA = "17841450714215905"  # @nexusssites
SERVICO = "https://api.render.com/v1/services/srv-d8tb3mog4nts73dced1g"
IG = "https://graph.instagram.com/v21.0/"
CAMPOS = "messages,messaging_postbacks,comments,live_comments"


def chamar(url, token, metodo="GET", corpo=None):
    pedido = urllib.request.Request(url, method=metodo, data=json.dumps(corpo).encode() if corpo is not None else None)
    pedido.add_header("Authorization", "Bearer " + token)
    pedido.add_header("Content-Type", "application/json")
    pedido.add_header("User-Agent", "painel")
    try:
        with urllib.request.urlopen(pedido, timeout=30) as resposta:
            return json.loads(resposta.read() or b"{}")
    except urllib.error.HTTPError as erro:
        texto = erro.read().decode(errors="replace")
        raise RuntimeError(f"{erro.code}: {texto[:200].replace(token, '***')}")


def salvar(token):
    env = (Path(__file__).resolve().parent.parent / ".env").read_text(encoding="utf-8")
    render = re.search(r"^RENDER_API_KEY=(.+)$", env, re.M).group(1).strip().strip('"')
    eu = chamar(IG + "me?fields=user_id,username", token)
    if str(eu.get("user_id")) != CONTA:
        raise RuntimeError(f"Essa chave é de @{eu.get('username')}, não de @nexusssites.")
    chamar(SERVICO + "/env-vars/INSTAGRAM_NEXUS_ACCESS_TOKEN", render, "PUT", {"value": token})
    hoje = date.today().isoformat()  # o painel lembra por e-mail no 50º dia
    chamar(SERVICO + "/env-vars/INSTAGRAM_NEXUS_TOKEN_DATA", render, "PUT", {"value": hoje})
    chamar(IG + "me/subscribed_apps?" + urllib.parse.urlencode({"subscribed_fields": CAMPOS}), token, "POST")
    chamar(SERVICO + "/deploys", render, "POST", {})


def main():
    janela = tk.Tk()
    janela.title("Chave do Instagram da Nexus")
    janela.geometry("520x210")
    janela.attributes("-topmost", True)
    tk.Label(janela, text="Cole aqui a chave do @nexusssites (Ctrl+V ou botão Colar):", font=("Segoe UI", 11)).pack(pady=(18, 8))
    campo = tk.Entry(janela, show="•", width=55, font=("Segoe UI", 11))
    campo.pack()
    campo.focus_set()
    aviso = tk.Label(janela, text="", wraplength=480, font=("Segoe UI", 10))

    def colar():
        try:
            valor = janela.clipboard_get()
        except tk.TclError:
            return
        campo.delete(0, "end")
        campo.insert(0, valor.strip())

    def gravar():
        token = "".join(campo.get().split())
        if len(token) < 50:
            aviso.config(text="Cole a chave inteira antes de salvar.", fg="#b91c1c")
            return
        aviso.config(text="Salvando...", fg="#333")
        janela.update()
        try:
            salvar(token)
        except Exception as erro:  # mostra na janela; nada vai para arquivo
            aviso.config(text=f"Não salvou: {erro}", fg="#b91c1c")
            return
        campo.delete(0, "end")
        janela.clipboard_clear()
        aviso.config(text="Pronto! Chave salva e recebimento ligado. Pode fechar e me avisar.", fg="#15803d")

    botoes = tk.Frame(janela)
    botoes.pack(pady=12)
    tk.Button(botoes, text="Colar", width=12, command=colar).pack(side="left", padx=6)
    tk.Button(botoes, text="Salvar", width=12, command=gravar).pack(side="left", padx=6)
    aviso.pack()
    janela.bind("<Return>", lambda _: gravar())
    janela.mainloop()


if __name__ == "__main__":
    main()

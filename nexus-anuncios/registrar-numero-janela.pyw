# Janela para o usuário registrar o (47) 3150-0090 na API do WhatsApp. O PIN é digitado por ele, aparece como bolinhas
# e vai direto para a Meta: não é gravado em arquivo nem em registro. Registrar não envia mensagem.
# Uso: dois cliques, ou: pythonw nexus-anuncios/registrar-numero-janela.pyw
import json
import pathlib
import re
import tkinter as tk
import urllib.error
import urllib.request

NUMERO = "1519956041191918"
ENV = pathlib.Path(__file__).resolve().parent.parent / ".env"


def token():
    achado = re.search(r"^NEXUS_ADS_TOKEN=(.+)$", ENV.read_text(encoding="utf-8"), re.M)
    return achado.group(1).strip().strip("\"'")


def registrar():
    pin, repetido = campo1.get().strip(), campo2.get().strip()
    if not re.fullmatch(r"\d{6}", pin):
        return avisar("O PIN precisa ter exatamente 6 números.", "#b00020")
    if pin != repetido:
        return avisar("Os dois campos estão diferentes.", "#b00020")
    avisar("Enviando para a Meta...", "#333333")
    janela.update()
    pedido = urllib.request.Request(
        f"https://graph.facebook.com/v21.0/{NUMERO}/register",
        data=json.dumps({"messaging_product": "whatsapp", "pin": pin}).encode(),
        headers={"Authorization": "Bearer " + token(), "Content-Type": "application/json"},
    )
    try:
        urllib.request.urlopen(pedido, timeout=40).read()
    except urllib.error.HTTPError as erro:
        detalhe = json.loads(erro.read() or b"{}").get("error", {})
        return avisar("Não registrou: " + (detalhe.get("error_user_msg") or detalhe.get("message") or str(erro)), "#b00020")
    except Exception as erro:
        return avisar(f"Não registrou: {erro}", "#b00020")
    campo1.delete(0, "end")
    campo2.delete(0, "end")
    botao.config(state="disabled")
    avisar("Número registrado. Pode fechar esta janela.", "#0a7d2c")


def avisar(texto, cor):
    aviso.config(text=texto, fg=cor)


janela = tk.Tk()
janela.title("Registrar o número (47) 3150-0090")
janela.geometry("440x300")
janela.attributes("-topmost", True)
fonte = ("Segoe UI", 11)
tk.Label(janela, text="PIN de 6 números", font=fonte).pack(pady=(18, 2))
campo1 = tk.Entry(janela, show="•", font=("Segoe UI", 16), width=12, justify="center")
campo1.pack()
tk.Label(janela, text="Repita o PIN", font=fonte).pack(pady=(12, 2))
campo2 = tk.Entry(janela, show="•", font=("Segoe UI", 16), width=12, justify="center")
campo2.pack()
botao = tk.Button(janela, text="Registrar", font=fonte, width=14, command=registrar)
botao.pack(pady=16)
aviso = tk.Label(janela, text="", font=fonte, wraplength=400, justify="center")
aviso.pack()
janela.bind("<Return>", lambda _: registrar())
campo1.focus_force()
janela.mainloop()

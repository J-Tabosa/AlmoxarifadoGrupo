"""Testa o acesso Master em uma base descartável com administrador inicial."""
import argparse
import os
import re
import secrets
import subprocess
from pathlib import Path
from cliente_teste import ClienteTeste, administrador_teste

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("url")
parser.add_argument("--api-dll", type=Path, required=True)
parser.add_argument("--base-descartavel", action="store_true", required=True)
args = parser.parse_args()

admin = administrador_teste(args.url)
conta_admin = admin.call("Auth/sessao")["conta"]
funcionario_admin = admin.call(f"Funcionario/{conta_admin['idFuncionario']}")
setor = funcionario_admin["idSetor"]
senha = secrets.token_urlsafe(20)
cadastro = {"idSetor": setor, "nomeFu": "Administração de teste", "cargo": "Gestor", "statusFu": "A",
            "senha": senha, "usuario": "admin-" + secrets.token_hex(5), "perfil": "administrador"}
admin.call("Funcionario", "POST", cadastro, 403)
admin.call("Funcionario", "POST", {**cadastro, "perfil": "master"}, 403)
admin.call("Funcionario", "POST", {**cadastro, "perfil": "consulta", "usuario": "PQSUP"}, 403)

def ativar():
    resultado = subprocess.run(["dotnet", str(args.api_dll), "--ativar-master"],
                               capture_output=True, text=True, check=True)
    achado = re.search(r"^Código de acesso: ([A-Za-z0-9]{6})$", resultado.stdout, re.MULTILINE)
    assert achado, "O comando não gerou um código alfanumérico de seis caracteres."
    return achado.group(1)

def testar_codigo_invalido(cliente, codigo):
    cliente.call("Auth/sessao")
    cliente.call("Auth/entrar", "POST", {"usuario": "PQSUP", "senha": codigo}, 401)

codigo_bloqueado = ativar()
tentativa_errada = ("a" if codigo_bloqueado[0] != "a" else "b") + codigo_bloqueado[1:]
anonimo = ClienteTeste(args.url)
for _ in range(5):
    testar_codigo_invalido(anonimo, tentativa_errada)
testar_codigo_invalido(anonimo, codigo_bloqueado)

master = ClienteTeste(args.url)
codigo = ativar()
assert master.entrar("PQSUP", codigo)["perfil"] == "master"
testar_codigo_invalido(anonimo, codigo)
assert master.call("diagnostico/esquema")["verificacaoBasicaOk"]
usuario_master = next(f for f in master.call("Funcionario") if f["perfil"] == "master")
assert all("senha" not in c.lower() and "tentativas" not in c.lower() for c in usuario_master)
chave_master = f"Funcionario/{usuario_master['idFuncionario']}/{usuario_master['idSetor']}"
admin.call(chave_master, "DELETE", code=403)
admin.call(chave_master, "PUT", {**usuario_master, "perfil": "consulta", "senha": senha}, 403)
master.call(chave_master, "PUT", {**usuario_master, "perfil": "consulta", "senha": senha}, 403)

administrador_novo = master.call("Funcionario", "POST", cadastro, 201)
chave_nova = f"Funcionario/{administrador_novo['idFuncionario']}/{administrador_novo['idSetor']}"
admin.call(chave_nova, "PUT", {**cadastro, "senha": "SenhaSemPermissao123"}, 403)
admin.call(chave_nova, "DELETE", code=403)
senha_nova = secrets.token_urlsafe(20)
master.call(chave_nova, "PUT", {**cadastro, "senha": senha_nova})
cliente_novo = ClienteTeste(args.url)
assert cliente_novo.entrar(cadastro["usuario"], senha_nova)["perfil"] == "administrador"

ativar()
master.call("Item", code=401)
assert admin.call("Auth/sessao")["conta"]["usuario"] == os.environ["ALMOX_ADMIN_USUARIO"]
print("OK: código único, limite de tentativas, revogação do acesso anterior e gestão de administradores pelo Master.")

"""Cliente HTTP dos testes locais, com cookie de sessão e token antifalsificação."""
import json
import os
from http.cookiejar import CookieJar
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPCookieProcessor, ProxyHandler, Request, build_opener


class ClienteTeste:
    def __init__(self, url):
        origem = urlsplit(url)
        if (origem.scheme not in ("http", "https") or origem.hostname not in ("localhost", "127.0.0.1", "::1")
                or origem.path not in ("", "/") or origem.query or origem.fragment or origem.username):
            raise ValueError("Informe a URL local da API sem caminhos nem credenciais.")
        self.base = url.rstrip("/") + "/api/"
        self.cookies = CookieJar()
        self.opener = build_opener(ProxyHandler({}), HTTPCookieProcessor(self.cookies))

    def call(self, path, method="GET", body=None, code=200, csrf=True):
        headers = {"Content-Type": "application/json"}
        if csrf and method not in ("GET", "HEAD"):
            token = next((c.value for c in self.cookies if c.name == "XSRF-TOKEN"), None)
            if token:
                headers["X-XSRF-TOKEN"] = token
        request = Request(self.base + path, None if body is None else json.dumps(body).encode(), headers, method=method)
        try:
            with self.opener.open(request, timeout=60) as response:
                status, raw = response.status, response.read()
        except HTTPError as erro:
            status, raw = erro.code, erro.read()
        assert status == code if code is not None else status in (200, 201, 204), (method, path, status, raw[:500])
        if raw and raw[:1] in (b"{", b"["):
            return json.loads(raw)
        return raw.decode() if raw else None

    def entrar(self, usuario, senha):
        self.call("Auth/sessao")
        self.call("Auth/entrar", "POST", {"usuario": usuario, "senha": senha}, 204)
        conta = self.call("Auth/sessao")["conta"]
        assert conta, "A sessão não foi iniciada."
        return conta


def administrador_teste(url):
    cliente = ClienteTeste(url)
    cliente.entrar(os.environ["ALMOX_ADMIN_USUARIO"], os.environ["ALMOX_ADMIN_SENHA"])
    return cliente

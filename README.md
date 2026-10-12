# WiresharkEasy

Mostra, em linguagem simples, quais programas do seu PC estão usando a internet
e com quem eles estão conversando. Só para Windows.

Funciona em duas camadas:

- **Conexões** – lê a tabela de conexões do Windows (via `psutil`). Não precisa
  de driver nem de administrador.
- **Volume de dados e nome dos sites** – usa o [Npcap](https://npcap.com) (o
  mesmo driver do Wireshark) para contar os bytes de cada conexão e ler os dois
  nomes que trafegam em texto aberto: a resposta do DNS e o SNI do início de uma
  conexão HTTPS. O conteúdo dos pacotes não é guardado. Sem o Npcap, o app
  continua funcionando, só sem essa parte. Se o Npcap foi instalado com a opção
  "restrict to administrators", o coletor precisa rodar como administrador.

Os dados nunca saem do PC: o coletor só escuta em `127.0.0.1`.

### Sobre os números

- Os bytes são os que passaram pela rede, com cabeçalhos e retransmissões –
  um download de 47,7 MB aparece como ~50 MB, como a operadora contaria.
- Os totais contam desde que o coletor foi aberto.
- Tráfego de uma porta que fechou antes da leitura seguinte (a cada 3 s) vai
  para "Programas já encerrados".
- Se o DNS do PC é criptografado (ex.: o "Real Site" do Avast), o nome dos
  sites vem só do SNI; conexões QUIC (HTTP/3) ficam só com o nome da empresa.

## Estrutura

- `backend/` – coletor em Python (FastAPI + psutil), porta 8765
  - `collector.py` lê as conexões e agrupa por programa
  - `friendly.py` traduz executáveis, nomes de servidores e portas para português
  - `resolver.py` descobre o nome do servidor (DNS reverso) em segundo plano
  - `ipdb.py` base local IP → empresa dona da rede e país de registro
  - `sniffer.py` captura via Npcap: bytes por conexão e nomes de sites (DNS/SNI)
  - `usage.py` soma os bytes por programa e calcula a velocidade
- `frontend/` – interface em React (Vite)

## Rodando

```bash
# backend (uma vez)
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt

# frontend (uma vez)
cd frontend
npm install
npm run build
```

Baixe a base de empresas e países (~9 MB, [iptoasn.com](https://iptoasn.com),
domínio público). Ela fica em `backend/data/`, fora do git; rode de novo de vez
em quando para atualizar:

```bash
cd backend
.venv\Scripts\python -m wiresharkeasy.ipdb
```

Sem ela o app funciona, mas muitos servidores aparecem como "não identificados".

Depois, só o coletor (ele também serve a interface já compilada):

```bash
cd backend
.venv\Scripts\python -m wiresharkeasy
```

Abra http://127.0.0.1:8765.

Para desenvolver a interface com recarga automática, deixe o coletor rodando e
use `npm run dev` em `frontend/` (http://localhost:5180, com proxy para `/api`).

## Testes

```bash
cd backend && .venv\Scripts\python -m pytest
cd frontend && npm test
```

## Roadmap

1. ✅ Programa → com quem está conectado (psutil + DNS reverso)
2. ✅ Empresa e país de qualquer IP (base local IP→ASN), mesmo sem DNS reverso.
   O país é o de **registro da rede**, não a localização física do servidor
   (um servidor do Google em São Paulo aparece como "Estados Unidos").
3. ✅ Volume de dados por programa e nome real dos sites (Npcap: DNS/SNI)
4. Classificação e alertas ("rastreador", "desconhecido enviando muito")
5. Histórico

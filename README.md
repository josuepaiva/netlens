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
- Na aba "Agora", os totais contam desde que o coletor foi aberto; a aba
  "Histórico" guarda tudo o que o coletor viu enquanto estava rodando.
- Tráfego de uma porta que fechou antes da leitura seguinte (a cada 3 s) vai
  para "Programas já encerrados".
- Se o DNS do PC é criptografado (ex.: o "Real Site" do Avast), o nome dos
  sites vem só do SNI; conexões QUIC (HTTP/3) ficam só com o nome da empresa.

### Alertas

Regras simples, cada uma explicando o que aconteceu e o que fazer
(`backend/wiresharkeasy/alerts.py`):

| Regra | Nível |
|---|---|
| Programa rodando de Downloads, Temp, Lixeira ou pasta Pública e usando a internet | Atenção; Perigo se enviou ≥ 1 MB |
| Programa desconhecido enviando ≥ 10 MB ou ≥ 1 MB/s | Atenção; Perigo a partir de 100 MB |
| Qualquer programa enviando ≥ 1 MB para servidores não identificados | Atenção |
| Programa conhecido enviando ≥ 200 MB e mais do que recebe (ex.: backup) | Informação |
| Conversa com rastreadores/anúncios conhecidos | Informação |

O botão "Entendi" esconde um alerta neste navegador; ele volta se ficar mais
grave.

Alertas de Atenção e Perigo também viram **notificações do Windows**, enviadas
pelo próprio coletor – chegam mesmo com o navegador fechado, e clicar abre o
app. Cada alerta notifica uma vez (de novo se piorar), no máximo 5 por minuto.
Elas aparecem com o nome "Windows PowerShell", que é quem as mostra; o modo
"Não incomodar" do Windows pode segurá-las na Central de Notificações.

Isto é um monitor, não um antivírus: malware que se injeta em um programa
legítimo aparece com o nome desse programa, e rootkits podem esconder conexões
do próprio Windows.

## Estrutura

Como o coletor funciona por dentro (fontes de dados, ciclo de 2 s, alertas,
histórico, privacidade): [backend/README.md](backend/README.md).

- `backend/` – coletor em Python (FastAPI + psutil), porta 8765
  - `collector.py` lê as conexões e agrupa por programa
  - `friendly.py` traduz executáveis, nomes de servidores e portas para português
  - `resolver.py` descobre o nome do servidor (DNS reverso) em segundo plano
  - `ipdb.py` base local IP → empresa dona da rede e país de registro
  - `sniffer.py` captura via Npcap: bytes por conexão e nomes de sites (DNS/SNI)
  - `usage.py` soma os bytes por programa e calcula a velocidade
  - `alerts.py` regras de alerta em português
  - `history.py` histórico em SQLite (uso por hora e alertas vistos)
  - `autostart.py` liga/desliga o início junto com o Windows
  - `notifier.py` notificações nativas do Windows para os alertas
- `backend/start_collector.pyw` – lançador sem janela usado no login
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

### Iniciar junto com o Windows

Para o histórico e os alertas funcionarem o tempo todo, o coletor pode iniciar
sozinho no login, sem janela (`pythonw.exe`). Fica registrado na chave de
inicialização do seu usuário (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`),
sem precisar de administrador:

```bash
cd backend
.venv\Scripts\python -m wiresharkeasy.autostart install
```

`status` mostra se está ativo e `uninstall` desfaz. Sem janela, os registros vão
para `backend/data/collector.log` (até 3 MB). Se a pasta do projeto mudar de
lugar, rode `install` de novo.

Para desenvolver a interface com recarga automática, deixe o coletor rodando e
use `npm run dev` em `frontend/` (http://localhost:5180, com proxy para `/api`).

## Testes

```bash
cd backend && .venv\Scripts\python -m pytest
cd frontend && npm test
```

### E2E (Playwright)

```bash
cd frontend
npx playwright install chromium   # uma vez
npm run test:e2e
```

Os testes e2e usam o app de verdade (API, alertas, histórico, notificador e a
interface compilada) servido por `backend/e2e_server.py` na porta **8799**, com
as fontes de dados trocadas por cenários controlados (`frontend/e2e/scenarios.js`):

- nada toca a rede do PC, o Npcap, a base de IPs real ou serviços externos;
- o histórico de cada teste fica num banco temporário;
- as notificações do Windows são só registradas, nunca mostradas.

O `playwright.config.js` recusa rodar contra a porta 8765 (o coletor que inicia
com o Windows), para nunca mexer no seu histórico real. O projeto `celular`
roda os testes marcados com `@celular` num Pixel 7.

## Roadmap

1. ✅ Programa → com quem está conectado (psutil + DNS reverso)
2. ✅ Empresa e país de qualquer IP (base local IP→ASN), mesmo sem DNS reverso.
   O país é o de **registro da rede**, não a localização física do servidor
   (um servidor do Google em São Paulo aparece como "Estados Unidos").
3. ✅ Volume de dados por programa e nome real dos sites (Npcap: DNS/SNI)
4. ✅ Classificação e alertas ("rastreador", "desconhecido enviando muito")
5. ✅ Histórico: volume por programa, por hora, e registro de alertas, em
   `backend/data/history.sqlite3` (só no PC, 90 dias). O coletor grava a cada
   2 s em segundo plano, mesmo com a página fechada.

## Licença

[MIT](LICENSE) © 2026 Josué Paiva

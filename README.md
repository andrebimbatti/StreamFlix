<p align="center">
  <img src="docs/brand/banner.png" alt="StreamFlix — seus cursos, seu ritmo." width="100%">
</p>

<p align="center">
  <b>Seu streaming de cursos local.</b><br>
  Aponte uma pasta do seu PC, o StreamFlix organiza as aulas em módulos e lembra exatamente onde você parou — no computador, no celular ou na TV.
</p>

<p align="center">
  <a href="https://github.com/andrebimbatti/StreamFlix/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/andrebimbatti/StreamFlix/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Node.js 22.13+" src="https://img.shields.io/badge/Node.js-22.13%2B-22D3B6?style=flat-square&logo=nodedotjs&logoColor=white">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-pronto-7C5CFF?style=flat-square&logo=docker&logoColor=white">
  <img alt="Sem build" src="https://img.shields.io/badge/front--end-sem%20build-FFB547?style=flat-square">
  <img alt="Licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-3a3459?style=flat-square">
</p>

---

<p align="center">
  <img src="docs/screenshots/home.png" alt="Tela inicial com 'Continuar assistindo' e a grade de cursos" width="100%">
</p>

## ✨ Recursos

- **Cursos em qualquer pasta do PC**: navegue pelas suas unidades e aponte a pasta do curso. Nada precisa ser copiado ou movido.
- **Bibliotecas**: aponte uma pasta onde *cada subpasta é um curso*. Cursos novos colocados lá aparecem sozinhos.
- **Organização automática**: subpastas viram módulos, com ordenação natural (`2. Aula` vem antes de `10. Aula`). Cursos com "uma pasta por aula" também são reconhecidos.
- **Continuar assistindo**: retoma do segundo exato em que você parou e sugere a próxima aula.
- **Progresso de verdade**: a aula conta como concluída aos 92% (os créditos finais não importam). Também dá para marcar e desmarcar aulas ou módulos inteiros na mão.
- **Perfis**: cada pessoa da casa tem o próprio progresso.
- **Player completo**: próxima aula automática com contagem regressiva, velocidade de 0,75× a 2,5× e atalhos de teclado.
- **Legendas**: arquivos `.srt`/`.vtt` ao lado do vídeo são ligados sozinhos (`aula.srt`, `aula.pt-BR.srt`, `aula_en.srt`...) e já aparecem ativados.
- **Materiais de apoio**: PDFs, textos, áudios e `.zip` das pastas do curso aparecem junto da aula ou do módulo. Textos abrem dentro do StreamFlix e áudios tocam com um clique.
- **Todos os formatos de vídeo**: `.ts`, `.avi`, `.wmv`, `.mkv` e outros são convertidos automaticamente com o ffmpeg.
- **Capas**: usa `capa.jpg` / `cover.png` / `folder.jpg` da pasta ou gera uma capa colorida automaticamente.
- **Instalável como app (PWA)**: abre em janela própria, com ícone na área de trabalho ou na tela inicial do celular.
- **Responsivo**: pensado para o celular desde o início.
- **Seguro por padrão**: pastas montadas somente leitura no Docker, só arquivos do catálogo são servidos e há senha opcional.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/curso.png" alt="Página do curso com módulos e progresso"></td>
    <td width="50%"><img src="docs/screenshots/player.png" alt="Player com a lista de aulas ao lado"></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile.png" alt="StreamFlix no celular: início, curso e player" width="100%">
</p>

## 🚀 Instalação

### Opção 1: com Docker (recomendado)

**Você vai precisar de:** [Git](https://git-scm.com/downloads) e [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows/macOS) ou Docker Engine (Linux).
O ffmpeg já vem dentro da imagem.

1. **Baixe o projeto:**

   ```bash
   git clone https://github.com/andrebimbatti/StreamFlix.git
   cd StreamFlix
   ```

2. **Diga onde ficam seus cursos.** Abra o [`docker-compose.yml`](docker-compose.yml) e ajuste as unidades (ou pastas) que o StreamFlix pode enxergar. O padrão mostra `C:` e `D:`:

   ```yaml
   environment:
     BROWSE_ROOTS: "C:=/host/c;D:=/host/d"   # rótulo=caminho dentro do container
   volumes:
     - streamflix-data:/data
     - C:/:/host/c:ro                          # :ro = somente leitura
     - D:/:/host/d:ro
   ```

   Para incluir a unidade `E:`, por exemplo, acrescente `;E:=/host/e` em `BROWSE_ROOTS` e a linha `- E:/:/host/e:ro` em `volumes`.

3. **Suba o container:**

   ```bash
   docker compose up -d --build
   ```

   A primeira vez leva alguns minutos (baixa a imagem do Node e o ffmpeg).

4. **Abra http://localhost:5000**, crie seu perfil e clique em **Adicionar curso** para apontar a pasta de um curso (ou uma pasta com vários cursos, como biblioteca).

5. **No celular**, na mesma rede Wi-Fi: abra `http://IP-DO-SEU-PC:5000`. O IP aparece com `ipconfig` (Windows) ou `ip a` (Linux).
   > Se não abrir, libere a porta 5000 no firewall do PC para a rede privada.

Para atualizar depois: `git pull` e `docker compose up -d --build` (perfis e progresso ficam guardados no volume `streamflix-data`).
Para parar: `docker compose down`.

> **Por que montar as unidades?** Um container só enxerga as pastas que você montar nele. Ao montar `D:\` como `/host/d` e dar a ela o rótulo `D:`, o StreamFlix mostra e guarda os caminhos como `D:/Cursos/...`, igualzinho ao Windows. Assim o mesmo banco funciona com ou sem Docker.
>
> No Linux/macOS: `BROWSE_ROOTS: "Cursos=/host/cursos"` e `- /home/voce/Cursos:/host/cursos:ro`.

> **Dica:** ajustes só do seu PC (outras unidades, porta 80, HTTPS) podem ficar num arquivo `docker-compose.override.yml` ao lado do `docker-compose.yml`. O Docker junta os dois sozinho, e esse arquivo não vai para o git.

### Opção 2: sem Docker

**Você vai precisar de:** [Node.js](https://nodejs.org) 22.13 ou mais novo (usa o SQLite embutido do Node, sem dependências nativas) e, para vídeos fora de `.mp4`/`.webm`, o [ffmpeg](https://ffmpeg.org/download.html) no PATH.

```bash
git clone https://github.com/andrebimbatti/StreamFlix.git
cd StreamFlix
npm install
npm start
```

Abra **http://localhost:5000**. Aqui o StreamFlix enxerga todas as unidades do PC, sem precisar configurar nada.

No Windows, basta dar dois cliques em **`iniciar.bat`**: ele instala o que falta, libera o acesso pela rede local e mostra no terminal o endereço para abrir no celular.

## 📲 Instalar como aplicativo

O StreamFlix é um PWA: dá para instalar e abrir como um app, sem barra do navegador.

| Onde | Como |
|------|------|
| **PC (Chrome/Edge)** | Abra `http://localhost:5000` e clique em **Instalar app** no topo ou no ícone ⊕ da barra de endereço. |
| **iPhone/iPad (Safari)** | Compartilhar → **Adicionar à Tela de Início**. Funciona até sem HTTPS. |
| **Android (Chrome)** | Menu ⋮ → **Instalar app**. Exige **HTTPS** (opcional, veja abaixo); sem ele, use **Adicionar à tela inicial** ou simplesmente o navegador. |

O passo a passo também aparece em **Ajustes → Instalar como aplicativo**.

### HTTPS na rede de casa (opcional, só para instalar no Android)

> **Não é obrigatório.** O StreamFlix funciona normalmente no celular sem nada disso: basta abrir no navegador o IP do seu PC com a porta do app, por exemplo **`http://192.168.0.10:5000`**, na mesma rede Wi-Fi. Você assiste, salva progresso e usa tudo igual.
> O HTTPS só serve para aparecer a opção **Instalar app** no Android (ícone na tela inicial e janela própria). Se quiser só um atalho, o menu ⋮ → **Adicionar à tela inicial** do Chrome também funciona sem HTTPS (abre como uma aba do navegador).

Os navegadores só permitem instalar apps a partir de `https://` ou `localhost`. Pelo IP da rede (`http://192.168.x.x`) o Android não oferece a instalação. A solução é criar uma pequena autoridade certificadora (CA) só sua:

1. **Gere os certificados** com o IP do PC (e, se quiser, um nome da rede). No Windows, rode no **Git Bash**, que já traz o `openssl`:

   ```bash
   bash scripts/gerar-certificados.sh 192.168.0.10 streamflix.lan
   ```

   Os arquivos vão para `certs/`, que não vai para o git. A CA criada **só vale para esses nomes/IPs**: mesmo instalada no celular, ela não serve para outros sites.

2. **Ligue o HTTPS** no `docker-compose.yml`: descomente a porta `443:5443`, as variáveis `TLS_CERT`, `TLS_KEY`, `CA_CERT` e `HTTPS_REDIRECT` e o volume `./certs/public:/certs:ro`. Depois rode `docker compose up -d`.

3. **No celular**, abra `http://IP-DO-PC:5000/streamflix-ca.crt` para baixar o certificado e instale como certificado de CA:
   - **Android:** Configurações → Segurança e privacidade → Mais configurações → Criptografia e credenciais → Instalar certificado → **Certificado de CA**.
   - **iPhone:** abra o arquivo → Ajustes → Perfil Transferido → Instalar; depois Ajustes → Geral → Sobre → Ajustes de Confiança de Certificado → ative "StreamFlix".

4. Abra **`https://IP-DO-PC`** e toque em **Instalar app**.

O passo a passo com os links certos também aparece em **Ajustes**, quando você abre o StreamFlix pelo `http://` no celular.

> Se o IP do PC mudar, rode o script de novo (e reinstale o certificado no celular). Vale fixar o IP do PC no roteador (reserva de DHCP).

## 📁 Como o StreamFlix lê as pastas

```
Fotografia do Zero/               ← curso
├── capa.jpg                      ← capa (opcional)
├── 01. Fundamentos/              ← módulo
│   ├── 01. Como a câmera enxerga.mp4
│   ├── 01. Como a câmera enxerga.srt   ← legenda (mesmo nome, ou .pt-BR.srt, _en.srt...)
│   └── 02. Abertura e profundidade.mp4
└── 02. Edição/
    ├── 01. Fluxo no Lightroom.mp4
    └── extra/
        └── presets.zip           ← material de apoio do módulo
```

- **Qualquer formato de vídeo**: `.mp4`, `.m4v` e `.webm` tocam direto. Os demais (`.ts`, `.mkv`, `.mov`, `.avi`, `.wmv`, `.flv`, `.mpg`, `.vob`, `.3gp`, `.m2ts`...) são convertidos para MP4 pelo **ffmpeg** na primeira vez que você assiste:
  - Se o vídeo já é H.264, só troca a "embalagem" (segundos, sem perda de qualidade).
  - Se não, recodifica (pode levar alguns minutos, só na primeira vez).
  - As próximas duas aulas são adiantadas em segundo plano.
  - Os convertidos ficam em cache (`CACHE_MAX_GB`, padrão 50 GB) e podem ser limpos em *Ajustes*.
  - Arquivos `.ts` de código TypeScript são reconhecidos pelo conteúdo e aparecem como material, não como aula.
  - Sem Docker, é preciso ter o [ffmpeg](https://ffmpeg.org) no PATH. A imagem Docker já inclui.
- Vídeos soltos na raiz do curso ficam no módulo **Aulas iniciais**.
- Se você renomear ou adicionar aulas, use **Reescanear** no menu do curso ou em *Ajustes*. Ao iniciar, o StreamFlix também relê tudo.

## ⚙️ Configuração

| Variável        | Padrão                         | Para que serve |
|-----------------|--------------------------------|----------------|
| `PORT`          | `5000`                         | Porta do servidor. |
| `HOST`          | `127.0.0.1` (`0.0.0.0` no Docker) | Interface de rede. `0.0.0.0` libera o acesso pela rede local. |
| `DATA_DIR`      | `./data` (`/data` no Docker)   | Onde fica o banco `streamflix.db` (perfis e progresso). |
| `BROWSE_ROOTS`  | letras de unidade no Windows, `/` no Linux | Unidades visíveis no navegador de pastas: `rótulo=caminho;...` |
| `AUTH_USER` / `AUTH_PASS` | vazio                | Liga a autenticação básica (recomendado se abrir para a rede). |
| `SCAN_ON_START` | `true`                         | Relê as pastas ao iniciar. |
| `CACHE_MAX_GB`  | `50`                           | Espaço máximo dos vídeos convertidos (os mais antigos saem primeiro). |
| `FFMPEG` / `FFPROBE` | `ffmpeg` / `ffprobe`      | Caminho dos executáveis, se não estiverem no PATH. |
| `TLS_CERT` / `TLS_KEY` | vazio                   | Caminhos do certificado e da chave: liga o HTTPS. |
| `CA_CERT`       | vazio                          | Certificado da CA local, oferecido em `/streamflix-ca.crt` para instalar no celular. |
| `HTTPS_PORT`    | `5443`                         | Porta interna do HTTPS. |
| `HTTPS_REDIRECT`| `true`                         | Com HTTPS ligado, redireciona `http://` → `https://`. |
| `HTTPS_PUBLIC_PORT` | `443`                      | Porta HTTPS usada no redirecionamento, se você mapear outra. |

## 🔁 Vindo da versão antiga (Python/Flask)

1. Adicione a antiga pasta `media` como **biblioteca**.
2. Em **Ajustes → Importar progress.json**, envie o arquivo `progress.json` antigo. O progresso entra no perfil atual.

Também dá para importar pelo terminal: `npm run import-progress -- caminho/progress.json`.

## 🧱 Por dentro

```
src/
├── server.js     rotas da API, streaming com Range, autenticação opcional
├── catalog.js    cursos, bibliotecas, varredura e navegador de pastas
├── scanner.js    lê a pasta e monta módulos, aulas, legendas e materiais
├── transcode.js  converte para MP4 (ffmpeg) os formatos que o navegador não toca
├── progress.js   progresso por perfil, "continuar assistindo", importação
├── roots.js      mapeia rótulos (D:) ⇄ caminhos reais (/host/d)
└── db.js         SQLite (node:sqlite)
public/           front-end em JavaScript puro, sem build
scripts/          importação do progresso antigo e geração de certificados HTTPS
test/             testes automáticos (npm test): varredura, caminhos e progresso
docs/brand/       logo, ícone 3D e o script do Blender que gera o banner
```

- **Backend:** Node.js + Express 5, com SQLite embutido no Node (`node:sqlite`).
- **Front-end:** HTML, CSS e JS puros, com rotas por hash.
- **Identidade:** violeta `#7C5CFF`, menta `#22D3B6` e âmbar `#FFB547` sobre `#0B0A14`. O banner e o ícone 3D são renderizados com o Blender (`docs/brand/render-banner.py`):

  ```bash
  blender -b --factory-startup --python docs/brand/render-banner.py -- docs/brand
  ```

## 🔒 Privacidade e segurança

- O StreamFlix **nunca altera** suas pastas. No Docker elas são montadas como somente leitura.
- Só os arquivos que estão no catálogo de um curso são servidos. Não há como baixar arquivos arbitrários pelo navegador.
- Tudo roda localmente, sem telemetria e sem dependências de serviços externos.
- Se for expor na rede, defina `AUTH_USER` e `AUTH_PASS`.

## 🧭 Decisões técnicas

| Decisão | Por quê |
|---|---|
| Reescrever em Node.js (a 1ª versão era Python/Flask) | Um processo só, com streaming nativo por `Range` no Express e fácil de empacotar em Docker. A versão antiga dependia de uma pasta `media/` fixa; a nova aponta para qualquer pasta do PC. |
| SQLite embutido no Node (`node:sqlite`) | Sem dependências nativas para compilar: `npm install` instala só o Express. Perfis e progresso ficam num único arquivo, fácil de guardar num volume Docker. |
| Front-end em JS puro, sem build | São poucas telas. Sem framework nem bundler o app abre rápido no celular e qualquer pessoa roda com `npm start`. |
| Converter com ffmpeg só o que o navegador não toca | `.mp4`/`.webm` tocam direto. Se o vídeo já é H.264 só troca o contêiner (segundos, sem perda); senão recodifica uma vez, adianta as próximas aulas e guarda em cache com limite (`CACHE_MAX_GB`). |
| Concluir a aula aos 92% | Créditos e encerramentos não deviam impedir a aula de contar como assistida (`COMPLETE_RATIO` em `src/progress.js`). |
| Rótulos de unidade (`D:` ⇄ `/host/d`) | No Docker o container vê `/host/d`, mas o banco guarda `D:/...`. Assim o mesmo banco funciona com e sem Docker (`src/roots.js`). |
| Pastas somente leitura e só servir o que está no catálogo | O app aponta para pastas pessoais: montagem `:ro` no Docker e nenhuma rota que entregue arquivo fora de um curso cadastrado. Senha opcional com comparação em tempo constante (`crypto.timingSafeEqual`). |
| PWA + HTTPS com autoridade certificadora local | Instalar como app no Android exige HTTPS. Uma CA própria com `nameConstraints` (só vale para os nomes e IPs da rede de casa) resolve sem expor nada à internet. |

## 🤝 Como foi desenvolvido

**O problema:** eu tinha uma versão em Python/Flask (StreamFlix Local) para assistir aos meus cursos baixados, mas ela dependia de uma pasta fixa e não era boa no celular. Eu queria algo com cara de streaming, que lembrasse onde parei e funcionasse no PC, no celular e na TV.

**Meu papel:**
- **Requisitos e produto:** defini que o app deveria rodar em Node + Docker, apontar pastas em qualquer lugar do PC, ser responsivo desde o início e ter perfis por pessoa da casa.
- **Identidade visual:** a marca, a paleta (violeta, menta e âmbar, sem vermelho, para ter identidade própria) e o banner/ícone 3D renderizados no Blender vêm da minha experiência como designer gráfico.
- **Testes de verdade:** usei o app com a minha biblioteca real de cursos (~111 GB), no PC e no celular pela rede local.
- **Correções:** cursos organizados com "uma pasta por aula" e materiais em `extra/` não eram reconhecidos. Reportei o caso e daí nasceu a regra de pastas-irmãs com um vídeo virarem aulas e a exibição dos materiais de apoio.
- **Migração:** pedi a importação do `progress.json` da versão antiga para não perder o progresso.

Implementado com auxílio do **Claude Code**: a IA escreveu a maior parte do código a partir das minhas especificações, e a coautoria aparece no histórico de commits. Cada mudança foi validada com uso real e por testes automáticos (`npm test`, também no CI, que ainda gera e sobe a imagem Docker).

## 📄 Licença

[MIT](LICENSE)

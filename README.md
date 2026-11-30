# FinGlobal — Gestão Financeira Multi-Moedas

![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Lucide React](https://img.shields.io/badge/Lucide_React-Icons-F56565?style=flat-square)
![AES-256-GCM](https://img.shields.io/badge/Backup-AES--256--GCM-10B981?style=flat-square)
![License](https://img.shields.io/badge/License-Apache_2.0-0EA5E9?style=flat-square)

**FinGlobal** é uma aplicação web completa de gestão financeira pessoal e internacional desenvolvida para consolidar contas, transações, orçamentos e metas em múltiplas moedas. Oferece conversão cambial automática para uma moeda base selecionável, **busca global simultânea no cabeçalho**, gráficos analíticos interativos, alertas orçamentários em tempo real, mapeamento geográfico de despesas com Google Maps Platform, **backup criptografado ponta a ponta (AES-256-GCM)**, **modo privacidade** e alternância entre **tema escuro** e **tema claro de alto contraste**.

---

## Sumário

- [Principais Funcionalidades](#principais-funcionalidades)
- [Tecnologias Utilizadas](#tecnologias-utilizadas)
- [Estrutura do Projeto](#estrutura-do-projeto)
- [Pré-requisitos](#pré-requisitos)
- [Instalação e Execução](#instalação-e-execução)
- [Configuração de Variáveis de Ambiente](#configuração-de-variáveis-de-ambiente)
- [Scripts Disponíveis](#scripts-disponíveis)
- [Backup Criptografado e Persistência](#backup-criptografado-e-persistência)
- [Segurança e Privacidade](#segurança-e-privacidade)
- [Licença](#licença)

---

## Principais Funcionalidades

### Gestão Multi-Moedas e Câmbio
- **8 Moedas Suportadas**: Real Brasileiro (`BRL`), Dólar Americano (`USD`), Euro (`EUR`), Libra Esterlina (`GBP`), Iene Japonês (`JPY`), Dólar Canadense (`CAD`), Dólar Australiano (`AUD`) e Franco Suíço (`CHF`).
- **Consolidação Dinâmica por Moeda Base**: altere a moeda principal no cabeçalho para recalcular instantaneamente patrimônio líquido, gráficos, metas, extratos e orçamentos.
- **Carteiras e Contas Globais**: gerencie contas correntes, investimentos, contas digitais internacionais (ex.: Wise, Nomad, Revolut), espécie e criptoativos em suas moedas nativas.
- **Calculadora de Câmbio**: conversor instantâneo entre pares de moedas com inversão rápida e tabela de cotações de referência.

### Sistema de Alertas Orçamentários
- **Limites Mensais por Categoria**: defina tetos de gasto em qualquer moeda com limiar configurável de aviso preventivo (entre `50%` e `95%`, padrão `80%`).
- **Notificações em Tempo Real (Toast)**: alerta imediato ao registrar uma despesa que leve a categoria à zona de atenção ou acima de `100%` do teto mensal.
- **Central de Alertas no Cabeçalho**: sino de notificações com contador dinâmico de categorias em atenção/excedidas e atalho para revisão.
- **Painel de Orçamentos & Alertas**: cards detalhados com barras de progresso, marcador do limiar de aviso e cálculo do valor restante ou excedido.

### Gráficos Analíticos Interativos
- **Fluxo de Caixa Mensal**: comparativo entre receitas, despesas e saldo líquido ao longo dos meses com detalhamento interativo ao passar o mouse.
- **Gastos por Categoria (Donut)**: distribuição percentual das despesas com seleção interativa e destaque por categoria.
- **Distribuição Patrimonial por Moeda**: barra segmentada e cards por divisa exibindo saldo nativo e equivalente convertido.
- **Evolução Acumulada de Despesas**: curva diária acumulada para acompanhar o ritmo de gastos no período.

### Mapa Geográfico de Despesas (Google Maps Platform)
- **Visualização Mundial**: mapa interativo com marcadores avançados (`AdvancedMarker`) exibindo bandeira e valor na moeda original da compra.
- **Detalhes por Estabelecimento**: janelas informativas (`InfoWindow`) com endereço, valor original, conversão na moeda base e atalho para registrar novos gastos no mesmo local.
- **Navegação Rápida & GPS**: atalhos por cidade, filtro por moeda, centralização na localização atual e sincronização automática do mapa com o tema claro/escuro (`LIGHT` / `DARK`).

### Backup em Nuvem Criptografado (AES-256-GCM)
- **Criptografia Ponta a Ponta no Navegador**: utiliza a Web Crypto API nativa com derivação de chave **PBKDF2-SHA256** (`250.000` iterações) e **AES-256-GCM** com *salt* e *IV* aleatórios por snapshot.
- **Cofre Criptografado Local**: salve, liste, baixe, restaure ou remova snapshots criptografados diretamente no navegador.
- **Exportação e Importação `.finglobal.json`**: baixe o envelope JSON criptografado, copie para a área de transferência ou importe arquivos (até 5 MB) com pré-visualização dos metadados antes de descriptografar.
- **Integração com API de Armazenamento Simples**: envie (`PUT` ou `POST`) e restaure (`GET`) o backup criptografado em qualquer endpoint HTTPS compatível com suporte opcional a *Bearer Token*.

### Experiência de Uso, Busca Global, Temas e Privacidade
- **Busca Global Simultânea (`Ctrl+K` / `⌘K`)**: barra de busca no cabeçalho que pesquisa simultaneamente **transações, contas e metas** (sem sensibilidade a acentos), exibe prévia agrupada instantânea com navegação direta e filtra em tempo real a visualização da aba ativa.
- **Tema Escuro & Tema Claro de Alto Contraste**: seletor no cabeçalho que adapta toda a interface, todos os gráficos SVG, modais, alertas e o Google Maps sem piscadas ao recarregar.
- **Modo Privacidade**: botão no cabeçalho que oculta instantaneamente saldos e valores financeiros sensíveis na tela.
- **Extrato, Filtros, CSV e Metas**: filtros combinados por tipo/moeda/categoria, exportação em CSV protegida contra injeção de fórmulas e controle de metas financeiras.

---

## Tecnologias Utilizadas

| Tecnologia | Finalidade |
| :--- | :--- |
| **[React 19](https://react.dev/)** | Construção da interface reativa e modular baseada em componentes e hooks |
| **[TypeScript](https://www.typescriptlang.org/)** | Tipagem estática rigorosa e validação de contratos de dados |
| **[Vite 8](https://vite.dev/)** | Bundler ultrarrápido e servidor de desenvolvimento |
| **[Tailwind CSS v4](https://tailwindcss.com/)** | Estilização utilitária responsiva com suporte a dual-theme (`@custom-variant dark`) |
| **[Lucide React](https://lucide.dev/)** | Biblioteca de ícones vetoriais acessíveis e consistentes |
| **[@vis.gl/react-google-maps](https://visgl.github.io/react-google-maps/)** | Integração oficial React com a Google Maps JavaScript API e `AdvancedMarker` |
| **Web Crypto API** | Criptografia nativa `AES-256-GCM` e derivação de chaves `PBKDF2-SHA256` sem dependências externas |

---

## Estrutura do Projeto

```text
.
├── .env.example
├── .gitignore
├── index.html
├── metadata.json
├── package.json
├── README.md
├── SECURITY.md
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── main.tsx                                    # Ponto de entrada e listener de proteção de cota de mapas
    ├── App.tsx                                     # Estado global, temas, navegação por abas e alertas
    ├── index.css                                   # Tailwind CSS v4, @custom-variant dark e tokens CSS de gráficos
    ├── types/
    │   └── finance.ts                              # Interfaces TypeScript (Transaction, Account, Budget, Goal, Alerts)
    ├── services/
    │   ├── currencyService.ts                      # Catálogo de moedas, conversão cambial e formatação
    │   └── backupService.ts                        # Criptografia AES-256-GCM, Cofre local e sincronização via API HTTPS
    ├── utils/
    │   └── security.ts                             # Validação de schema, sanitização de CSV e proteção de coordenadas
    ├── data/
    │   └── mockData.ts                             # Conjunto inicial de contas, transações, orçamentos e metas
    └── components/
        ├── budgets/
        │   ├── AlertToastStack.tsx                 # Pilha de notificações toast em tempo real
        │   └── BudgetAlertsSection.tsx             # Gestão de orçamentos mensais e alertas ativos
        ├── charts/
        │   ├── CashFlowChart.tsx                   # Gráfico comparativo de fluxo de caixa mensal
        │   ├── CategoryDonutChart.tsx              # Gráfico donut de despesas por categoria
        │   ├── CurrencyAllocationChart.tsx         # Alocação patrimonial por moeda
        │   └── SpendingTrendChart.tsx              # Gráfico de área de evolução acumulada de gastos
        ├── maps/
        │   └── ExpenseMap.tsx                      # Mapa interativo com Google Maps Platform (Light/Dark)
        └── modals/
            ├── AccountModal.tsx                    # Criação de contas e carteiras multi-moeda
            ├── BudgetModal.tsx                     # Criação e edição de limites orçamentários
            ├── CloudBackupModal.tsx                # Backup criptografado, cofre local e sincronização com API
            ├── CurrencyConverterModal.tsx          # Calculadora de câmbio entre moedas
            ├── GoalModal.tsx                       # Criação de metas de poupança
            └── TransactionModal.tsx                # Registro de receitas/despesas com geolocalização
```

---

## Pré-requisitos

Antes de iniciar, verifique se possui instalado em seu ambiente:

- **Node.js** `20.x` ou superior
- **npm** `10.x` ou superior (ou **Bun** / **pnpm** equivalente)
- Uma chave de API da **Google Maps Platform** (necessária apenas para renderizar a aba **Mapa de Gastos**)

---

## Instalação e Execução

1. **Clone o repositório:**
   ```bash
   git clone https://github.com/seu-usuario/finglobal.git
   cd finglobal
   ```

2. **Instale as dependências:**
   ```bash
   npm install
   ```

3. **Configure as variáveis de ambiente:**
   ```bash
   cp .env.example .env
   ```

4. **Inicie o servidor de desenvolvimento:**
   ```bash
   npm run dev
   ```

5. **Acesse a aplicação:**
   Abra [http://localhost:3000](http://localhost:3000) no navegador.

---

## Configuração de Variáveis de Ambiente

Crie um arquivo `.env` na raiz do projeto com base em `.env.example`. No Vite, variáveis acessíveis no navegador devem obrigatoriamente iniciar com o prefixo `VITE_`.

```env
# Chave da Google Maps Platform utilizada pelo componente ExpenseMap
VITE_GOOGLE_MAPS_API_KEY="SUA_CHAVE_GOOGLE_MAPS_API_KEY"
```

### Tabela de Variáveis

| Variável | Obrigatória | Descrição |
| :--- | :---: | :--- |
| `VITE_GOOGLE_MAPS_API_KEY` | Sim (para o Mapa) | Chave da Google Maps Platform usada na aba **Mapa de Gastos** para exibir o mapa interativo e os marcadores avançados. |

### Como configurar e proteger a chave do Google Maps

1. Acesse o [Google Cloud Console — Credenciais](https://console.cloud.google.com/google/maps-apis/credentials?utm_campaign=gmp_mcp_codeassist_v1_aistudio) e selecione seu projeto.
2. Habilite a **Maps JavaScript API**.
3. Gere a chave de API e insira-a em `VITE_GOOGLE_MAPS_API_KEY` no arquivo `.env` local.
4. Restrinja a chave por **Referenciadores HTTP** (`http://localhost:3000/*` em desenvolvimento e `https://seu-dominio.com/*` em produção) e limite-a às APIs estritamente utilizadas.
5. Nunca versione o arquivo `.env` no Git — o `.gitignore` já bloqueia arquivos `.env*` e backups `*.finglobal.json`.

---

## Scripts Disponíveis

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor de desenvolvimento Vite na porta `3000` (`--host=0.0.0.0`). |
| `npm run build` | Gera o bundle de produção otimizado na pasta `dist/`. |
| `npm run preview` | Serve localmente o build gerado em `dist/` para validação antes do deploy. |
| `npm run lint` | Executa a checagem de tipos TypeScript (`tsc --noEmit`). |
| `npm run clean` | Remove os diretórios temporários de build (`dist/`). |

---

## Backup Criptografado e Persistência

- **Armazenamento Local Validado**: contas, transações, orçamentos, metas, cotações, moeda base e preferência de tema são salvos no `localStorage` sob o prefixo `finglobal_*` com validação de estrutura em tempo de leitura.
- **Cofre e Portabilidade**: os snapshots salvos no cofre (`finglobal_encrypted_vault`), exportados como `.finglobal.json` ou enviados para APIs externas contêm apenas o envelope criptografado em **AES-256-GCM**.
- **Credenciais Apenas em Memória**: senhas de criptografia e tokens Bearer utilizados na sincronização com APIs externas nunca são gravados no `localStorage` nem no `sessionStorage`, sendo limpos automaticamente ao fechar o modal.

---

## Segurança e Privacidade

O projeto adota práticas defensivas detalhadas em [`SECURITY.md`](./SECURITY.md):

- Proteção contra vazamento de segredos via `.gitignore` (`.env*`, chaves privadas, certificados e arquivos `*.finglobal.json`).
- Validação rigorosa de schema em dados lidos do `localStorage` e em backups restaurados.
- Neutralização de fórmulas em células exportadas para CSV (prevenção de *CSV Injection*).
- Exigência de HTTPS em endpoints externos de backup (com exceção de `localhost` para desenvolvimento).
- Política restritiva de `Referrer-Policy` (`strict-origin-when-cross-origin`) e Modo Privacidade integrado na interface.

---

## Licença

Este projeto é distribuído sob a licença **Apache 2.0**. Consulte [LICENSE](https://www.apache.org/licenses/LICENSE-2.0) para mais detalhes.

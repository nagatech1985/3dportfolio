# Nagatech

Site institucional da NAGATECH com demonstração interativa de modelos 3D em
formato GLB. A página inicial apresenta os segmentos e produtos; a página
`livedemo.html` reúne a seleção de modelos e os controles de visualização.

## Requisitos

- Node.js e npm instalados.
- Navegador moderno com suporte a WebGL.
- Conexão com a internet para carregar o componente `model-viewer`, o Bootstrap
  e as fontes externas usadas pela interface.

O plugin Static Forms da Cloudflare e o Wrangler são dependências npm do
projeto. O `model-viewer`, o Bootstrap e as fontes são carregados pelo navegador
a partir de CDNs.

## Iniciar o site

Na raiz do repositório, execute:

```powershell
npm start
```

O comando inicia o servidor local e o monitoramento da pasta `models`. Abra no
navegador o endereço exibido no terminal; por padrão:

```text
http://127.0.0.1:3000
```

Use a seção **Demo** na página inicial ou acesse
`http://127.0.0.1:3000/livedemo.html` para abrir o visualizador interativo.

Mantenha o terminal aberto enquanto estiver usando o site. Para encerrar o
servidor e o monitoramento, pressione `Ctrl+C`.

## Testar o formulário Cloudflare

O comando `npm start` serve as páginas para visualizar o site, mas não executa
as Pages Functions. Para testar o envio do formulário localmente, instale as
dependências e inicie o Wrangler:

```powershell
npm install
npm run pages:dev
```

O formulário da página inicial é processado pelo plugin Static Forms em
`functions/api/submit.js`. O plugin valida a solicitação e devolve uma resposta
ao navegador; ele não armazena os dados nem envia e-mail. Para persistir as
solicitações ou encaminhá-las à equipe, é necessário configurar um destino,
como uma integração de e-mail ou um binding KV.

## Visualizar um arquivo GLB local

Para abrir um modelo do seu computador sem adicioná-lo à biblioteca, inicie o
servidor com `npm start` e acesse
`http://127.0.0.1:3000/local-viewer.html`. Escolha um arquivo `.glb` ou
arraste-o para a área de visualização. O arquivo é carregado no navegador por
uma URL temporária local e não é enviado ao servidor. É necessária conexão com
a internet para carregar o componente `model-viewer` usado pela página.

Na página local, arraste o modelo para girar e use a roda do mouse ou a pinça
para aproximar e afastar. Os botões oferecem somente as vistas ortogonais
frontal, posterior, laterais direita e esquerda, superior e inferior, com
transições suaves. **Home** restaura o enquadramento inicial; os botões de zoom
e tela cheia controlam a visualização. Os ícones de cubo alternam entre a
exibição renderizada e os contornos das arestas; o modo de contorno carrega
Three.js sob demanda e também precisa de conexão com a internet. A animação de
instrução do dedo fica desativada nessa página.

> Abra o endereço HTTP local, não o arquivo `index.html` diretamente. Ao abrir
> a página como `file:///...`, não há um processo Node.js para observar a pasta
> e gerar a lista automaticamente.

### Alterar a porta

Se a porta padrão já estiver em uso, defina `PORT` antes de iniciar. No
PowerShell:

```powershell
$env:PORT = "3001"
npm start
```

Nesse exemplo, abra `http://127.0.0.1:3001`. A porta deve ser um número inteiro
entre 1 e 65535.

## Adicionar ou remover modelos

1. Copie um arquivo `.glb` para a pasta `models` na raiz do projeto.
2. Deixe a cópia terminar. O monitor aguarda o arquivo estabilizar antes de
   processá-lo.
3. Com `npm start` em execução, o manifesto é regenerado automaticamente e a
   lista na página é atualizada em alguns segundos.
4. Selecione o novo modelo na lista para carregá-lo no visualizador.

Não é necessário editar `models.json` nem executar um comando manual para cada
modelo. O navegador consulta o manifesto a cada três segundos; quando o seu
conteúdo muda, a interface atualiza a lista. O modelo selecionado permanece
selecionado se ainda existir. Caso ele tenha sido removido, a interface escolhe
outro modelo disponível.

São considerados arquivos regulares cuja extensão seja `.glb`, sem distinção
entre maiúsculas e minúsculas. Subpastas, arquivos `.gltf` e outros formatos não
são adicionados à lista.

O nome exibido é obtido do nome do arquivo sem a extensão, substituindo `_` e
`-` por espaços. Por exemplo, `Minha_Peca.glb` aparece como “Minha Peca”. A
lista é ordenada pelo nome, considerando a localidade `pt-BR`.

## Formato e validação dos modelos

Os modelos devem ser arquivos **GLB 2.0** válidos. O gerador lê o bloco JSON do
GLB e precisa encontrar uma cena principal, nós e limites de posição (`min` e
`max`) nos accessors das geometrias para calcular o enquadramento inicial.

Se um arquivo estiver incompleto, corrompido ou não tiver a estrutura esperada,
o gerador registra a falha no terminal e mantém o manifesto anterior. Verifique
se a cópia terminou e se o arquivo pode ser aberto em uma ferramenta compatível
com glTF/GLB; depois substitua ou copie novamente o arquivo para gerar a lista.

## Comandos disponíveis

| Comando | O que faz |
| --- | --- |
| `npm start` | Inicia o servidor local e observa `models`. É o fluxo recomendado para usar o site e atualizar a lista automaticamente. |
| `npm run pages:dev` | Inicia o Wrangler Pages localmente para testar as Pages Functions e o formulário Cloudflare. |
| `npm run models:generate` | Lê os modelos existentes e gera `models.json` uma vez. Útil para atualizar o manifesto manualmente ou diagnosticar um modelo. |
| `npm run models:watch` | Observa `models` e regenera o manifesto, sem iniciar o servidor do site. Use quando já houver outro servidor HTTP servindo os arquivos. |

O servidor local e o monitor podem ser usados separadamente, mas, no uso normal,
`npm start` já inicia ambos.

## Como a atualização automática funciona

1. `scripts/dev-server.js` inicia o monitor e serve os arquivos de `public/`
   em `127.0.0.1`, na porta configurada. O manifesto, os modelos e os ícones,
   que permanecem na raiz do projeto, também são disponibilizados pelo servidor.
2. `scripts/watch-models.js` observa a pasta `models`. Eventos de arquivos `.glb`
   iniciam uma espera curta; o monitor compara nome, tamanho e data de
   modificação para evitar processar um arquivo enquanto ele ainda está sendo
   copiado.
3. Quando os arquivos ficam estáveis, o monitor chama
   `scripts/generate-models.js`.
4. O gerador encontra os arquivos `.glb`, extrai o nome e calcula os dados de
   enquadramento. Em seguida, grava a lista completa em `models.json`.
5. `public/js/main.js` busca `models.json` ao iniciar e a cada três segundos,
   sem usar cache. Quando detecta uma lista diferente, atualiza os botões de
   seleção.
6. Ao selecionar um modelo, a interface define o arquivo como origem do
   componente `<model-viewer>`.

O manifesto contém uma entrada por arquivo, com:

- `file`: nome do arquivo `.glb`, usado para carregar o modelo;
- `name`: nome legível mostrado na lista;
- `focus.target`: ponto central usado como alvo da câmera;
- `focus.radius`: distância de referência para enquadramento e limites de zoom.

Para calcular o enquadramento, o gerador transforma os limites das geometrias
pela matriz de cada nó e combina os limites resultantes da cena. Superfícies
planas identificadas como `plane`, `ground`, `floor`, `piso` ou `chão` são
excluídas do foco quando há outras geometrias apropriadas. O raio resultante
também é limitado a um valor mínimo para evitar enquadramentos inválidos.

## Controles do visualizador

- **Lista de modelos:** seleciona qual modelo carregar.
- **Arrastar sobre o modelo:** gira a câmera.
- **Roda do mouse ou gesto de pinça:** aproxima ou afasta.
- **3D, Topo e Lado:** seleciona ângulos predefinidos.
- **Cubo de orientação:** seleciona as vistas frontal, traseira, laterais,
  superior e inferior. Também pode ser arrastado; os botões acima e abaixo
  selecionam as vistas superior e inferior.
- **Modo de exibição:** alterna entre a exibição renderizada e os contornos das
  arestas do modelo.
- **Enquadrar modelo:** reposiciona o enquadramento considerando o modelo
  selecionado.
- **Aproximar e Afastar:** ajusta o zoom dentro dos limites calculados para o
  modelo.
- **Girar automaticamente:** alterna a rotação automática.
- **Restaurar visualização:** volta ao ângulo inicial.
- **Tela cheia:** expande ou fecha a área do visualizador.

Em dispositivos móveis, arraste para girar e use dois dedos para aproximar ou
afastar.

## Estrutura do projeto

```text
.
├── functions/
│   └── api/
│       └── submit.js           # Plugin Static Forms e validação do formulário
├── models/                     # Arquivos GLB disponíveis
├── scripts/
│   ├── dev-server.js           # Servidor HTTP local e inicialização do monitor
│   ├── generate-models.js      # Geração de models.json e cálculo do foco
│   └── watch-models.js         # Monitoramento de alterações na pasta models
├── public/
│   ├── css/
│   │   ├── local-viewer.css    # Estilos da página para arquivos GLB locais
│   │   └── styles.css          # Layout, responsividade e estilos da interface
│   ├── img/                    # Imagens e logos
│   ├── js/
│   │   ├── anchor-scroll.js    # Navegação suave entre seções
│   │   ├── contact-form.js     # Envio assíncrono do formulário de contato
│   │   ├── local-viewer.js     # Carregamento local de arquivos GLB
│   │   └── main.js             # Lista, seleção, câmera e controles do visualizador
│   ├── index.html              # Site institucional e apresentação dos produtos
│   ├── livedemo.html           # Demonstração interativa dos modelos 3D
│   └── local-viewer.html       # Página para abrir arquivos GLB locais
├── favicon.ico
├── favicon.svg
├── models.json                 # Manifesto gerado dos modelos
├── package.json                # Comandos npm e dependências do projeto
└── package-lock.json           # Versões instaladas das dependências
```

`models.json` é um arquivo gerado. Com o monitor em execução, evite editá-lo
manualmente: suas alterações serão substituídas na próxima geração.

## Solução de problemas

### A página não abre

- Confirme que `npm start` continua em execução no terminal.
- Acesse o endereço HTTP exibido pelo servidor, normalmente
  `http://127.0.0.1:3000`.
- Se a porta estiver ocupada, tente outra usando a variável `PORT`.

### O modelo não aparece na lista

- Confirme que o arquivo está diretamente na pasta `models` e tem extensão
  `.glb`.
- Confirme que o terminal de `npm start` continua aberto e procure mensagens de
  erro do monitor ou do gerador.
- Aguarde a cópia do arquivo terminar e alguns segundos para a geração e a
  atualização da página.
- Para diagnosticar manualmente, pare o processo atual com `Ctrl+C` e execute
  `npm run models:generate`. O comando informa se algum arquivo não passou na
  validação.

### O modelo aparece, mas não carrega no visualizador

- Confira se o arquivo GLB está íntegro e compatível com glTF 2.0.
- Verifique no terminal se houve erro ao ler o GLB ou calcular os limites da
  cena.
- Confirme que o navegador tem acesso à internet para carregar
  `model-viewer` e os recursos externos da interface.

### O arquivo local não carrega

- Confirme que selecionou um arquivo `.glb` válido e que o navegador oferece
  suporte a WebGL.
- Confirme que há conexão com a internet para carregar `model-viewer`.
- Se o modelo da biblioteca funcionar, mas o arquivo local não, valide o GLB
  em uma ferramenta compatível com glTF 2.0.

### O site abre, mas fontes ou estilos externos estão ausentes

Bootstrap e as fontes são carregados de CDNs. Sem conexão com a internet, esses
recursos podem não estar disponíveis; os arquivos locais da aplicação continuam
sendo servidos pelo servidor local.

## Uso em hospedagem

`npm start` é um servidor de desenvolvimento local, limitado a `127.0.0.1`; não
é um servidor de produção e não aceita conexões de outros dispositivos da rede.
Em uma hospedagem estática, os arquivos do projeto, os modelos e um
`models.json` atualizado precisam ser publicados juntos. Para detectar
inclusões feitas diretamente no disco de um servidor remoto, é necessário
configurar um processo de monitoramento nesse servidor ou integrar a geração do
manifesto ao processo de publicação.

No Cloudflare Pages, configure o diretório raiz como a raiz do repositório e
`public` como diretório de saída. Mantenha `functions/api/submit.js` na pasta
`functions` da raiz, fora de `public`, para que a rota `/api/submit` seja
publicada como Pages Function. Após alterar essa configuração, faça um novo
deploy.

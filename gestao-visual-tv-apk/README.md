# Gestão Visual — Android TV / Google TV APK

Aplicativo WebView em tela cheia para Android TV / Google TV que abre automaticamente o painel **Gestão Visual**:

- **URL inicial:** `https://gest-o-de-produ-o-2026.pages.dev/tv`
- **Pacote:** `com.manupackaging.gestaovisual.tv`
- **Tela cheia em paisagem (landscape)**, sem barra de endereço ou barras do sistema
- **JavaScript, DOM Storage, Cookies e aceleração de hardware** ativados
- **Wake Lock + `FLAG_KEEP_SCREEN_ON`**: mantém a tela da TV sempre ligada enquanto o app estiver aberto
- **Suporte ao controle remoto (D-pad/foco)**, recarregamento pelo botão `Menu`/`Info` e proteção contra saída acidental (duplo clique no botão Voltar)
- **Reconexão automática** a cada 15 segundos se a TV ligar antes do Wi-Fi conectar

## Arquivo pronto para instalação (sideload)

- `GestaoVisual-TV-debug.apk`

## Como instalar na Android TV / Google TV

1. Copie `GestaoVisual-TV-debug.apk` para um pen drive (ou envie via aplicativo *Send Files to TV* / *Downloader* / `adb install GestaoVisual-TV-debug.apk`).
2. Na TV, ative a permissão de instalar apps de fontes desconhecidas para o gerenciador de arquivos utilizado.
3. Abra o arquivo `.apk` e clique em **Instalar**.
4. O aplicativo **Gestão Visual** aparecerá diretamente na tela inicial do Android TV / Google TV com o banner e o ícone do projeto.

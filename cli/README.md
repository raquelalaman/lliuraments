# Lliuraments CLI

CLI mínima de Node.js (20 o superior, mòduls ES, sense dependències) per a les dades de Lliuraments.

## Com s'executa

```sh
cd cli
npm start
```

## Com fer una pregunta

Passa la pregunta com a argument:

```sh
npm start -- "Quantes pràctiques té pendents Maria?"
```

Si no passes cap pregunta, el programa mostra com s'utilitza i surt.

## Configuració

La configuració es llegeix de `cli/settings.env`. Hi ha un exemple a `cli/settings.env.example`:

```sh
cp settings.env.example settings.env
```

I omple `OPENAI_API_KEY` amb la teva clau. El fitxer `settings.env` està ignorat per git (regla `*.env`).
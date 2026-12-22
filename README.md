# Lliuraments

**Lliuraments** és un gestor d'entregues de classe pensat per a una sola persona docent. Mostra un tauler on cada fila és un alumne i cada columna és una pràctica, i indica l'estat de lliurament de cada parella:

- **Lliurat** — l'entrega hi és i la data és igual o anterior a la data límit.
- **Tard** — l'entrega hi és però la data és posterior a la data límit.
- **Pendent** — encara no hi ha cap entrega.

## Què s'hi pot fer

- Veure el tauler: alumnes per pràctiques, amb l'estat i la data de cada entrega.
- Marcar un lliurament: triar una data a la cel·la; l'estat (a temps o tard) se'n deriva sol.
- Desfer un lliurament amb el botó «Desfer».
- Gestionar alumnes: afegir-ne, editar-ne i eliminar-ne (en eliminar-ne un, se'n van també totes les seves entregues).
- Gestionar pràctiques: afegir-ne, editar-ne i eliminar-ne (en eliminar-ne una, se'n van també totes les seves entregues).
- Resum de cada columna: percentatge d'entregues, dies que falten per a la data límit i si la data límit ja ha passat.
- Resum de cada fila: recompte de Lliurat, Tard i Pendent per alumne.
- Adaptació a mòbil: per sota dels 700 px, la taula es converteix en una targeta per alumne.

## Requisits

- [Node.js](https://nodejs.org) (qualsevol versió recent). El projecte **no té cap dependència**: només fa servir mòduls integrats de Node.

## Engegar l'aplicació

```sh
npm start
```

Després obre <http://localhost:3000> al navegador. Per fer servir un altre port, estableix la variable d'entorn `PORT`:

```sh
PORT=8080 npm start
```

## Executar les proves

```sh
npm test
```

Aquesta ordre executa `node --test` sobre els tests de `tests/`.

## Estructura de carpetes

```text
.
├── server.js              # Servidor Node: arxius estàtics + API JSON
├── webs/                  # L'aplicació web
│   ├── index.html
│   ├── styles.css
│   ├── main.js            # Codi del DOM
│   └── lliuraments.js     # Lògica de l'app com a funcions pures
├── data/
│   └── lliuraments.json   # Fitxer de dades
├── tests/                 # Proves (node --test)
│   ├── lliuraments.test.mjs
│   └── api.test.mjs
├── tasks/                 # Fitxers de tasques amb criteris d'acceptació
├── .agents/               # Arnès d'OpenCode (agents, ordres i habilitats)
├── PLAN.md                # Pla de tasques i estats
├── AGENTS.md              # Regles per als agents
├── opencode.json          # Configuració de l'OpenCode
└── package.json
```

## Les dades

Les dades es desen a `data/lliuraments.json`. El fitxer té tres llistes:

```json
{
  "practices": [
    { "id": 1, "title": "Scraper de premsa local", "dueDate": "2026-11-20" }
  ],
  "students": [
    { "id": 1, "name": "Maria Puig", "group": "1SMR" }
  ],
  "deliveries": [
    { "studentId": 1, "practiceId": 1, "date": "2026-11-18" }
  ]
}
```

- Les dates es desen com a `AAAA-MM-DD` i es mostren com a `DD/MM/AAAA`.
- `deliveries` enllaça un alumne amb una pràctica mitjançant `studentId` i `practiceId`.
- El servidor llegeix el fitxer a cada petició i escriu de manera atòmica (primer un fitxer temporal i després el canvia de nom), sense guardar cap còpia a memòria.

## Rutes de l'API

| Mètode | Ruta | Descripció |
|---|---|---|
| GET | `/api/data` | Totes les dades (pràctiques, alumnes i entregues) |
| POST | `/api/students` | Afegeix un alumne `{ name, group }` |
| PUT | `/api/students/:id` | Actualitza un alumne |
| DELETE | `/api/students/:id` | Elimina un alumne (i les seves entregues) |
| POST | `/api/practices` | Afegeix una pràctica `{ title, dueDate }` |
| PUT | `/api/practices/:id` | Actualitza una pràctica |
| DELETE | `/api/practices/:id` | Elimina una pràctica (i les seves entregues) |
| PUT | `/api/deliveries/:studentId/:practiceId` | Marca l'entrega de la parella `{ date }` |
| DELETE | `/api/deliveries/:studentId/:practiceId` | Esborra l'entrega de la parella |

Tota escriptura correcta respon `200` amb totes les dades actualitzades. Dades invàlides responen `400` i un id desconegut respon `404`; totes dues amb cos `{ "error": "missatge" }` i sense modificar les dades.

## Avís important

Aquesta és una eina per a **un sol usuari**, **sense login** ni autenticació. Està pensada per executar-se a l'ordinador del docent, **no per publicar-se a internet amb dades reals d'alumnes**. No hi ha cap control d'accés: qui pugui arribar al servidor podrà llegir i modificar totes les dades.

## Desenvolupament amb agents

Aquest projecte es desenvolupa amb agents d'OpenCode. Les regles que han de seguir (agents, ordres, habilitats i flux de feina per tasques) són a [`AGENTS.md`](AGENTS.md).
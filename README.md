# FORDPHARMACY (version 1)

Needs Node.js 20+ and PostgreSQL. Create an empty database called `fordpharmacy`.

## Run the server
    cd server
    cp .env.example .env     # then edit both values
    npm install
    npm run setup
    npm run dev

## Run the website (second terminal)
    cd client
    npm install
    npm run dev

Open http://localhost:5173 and sign in as `owner`.
Forgot the password? Change OWNER_PASSWORD in server/.env and run `npm run setup`.

This is for development. Not yet built: purchases and suppliers, void and returns,
receipts, reports and profit, expenses, audit log, stock adjustments, backup, HTTPS,
PWA install and remote access. Do not run a real shop on it yet.

# actronair-monitor

Logs ActronAir Neo cloud API response times and service status to `data.csv`.

## Usage

Requires Node 18+ and TypeScript (`tsc`).

Create `.env`:

```
SERIAL=your-ac-serial
EMAIL=your-actron-email
PASSWORD=your-actron-password
INTERVAL_SECONDS=60
```

Then run:

```
npm install
npm run build
node dist/index.js
```

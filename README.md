# TRACERT — Network Path Visualizer

A full-stack traceroute visualizer. Enter any hostname and see each network hop plotted on a NASA satellite world map, from the server's perspective. Built with Flask + React, deployed via Docker.

## Project Structure

```
tracert/
├── backend/
│   ├── app.py            # Flask API — runs traceroute, geolocates hops
│   ├── requirements.txt
│   └── Dockerfile        # Ubuntu 22.04 base with traceroute installed
├── frontend/
│   ├── src/
│   │   ├── App.jsx       # React UI — NASA map + SVG overlay + hop table
│   │   └── main.jsx
│   ├── public/
│   │   └── map.gif       # NASA satellite world map (copy from mytracert/)
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   ├── nginx.conf        # Used in production build only
│   └── Dockerfile
└── docker-compose.yml
```

> **One-time setup:** copy the map image into the frontend public folder before running:
> ```bash
> cp ../mytracert/map.gif frontend/public/map.gif
> ```

---

## Development (hot reload)

Both services support hot reload — no rebuild needed when editing code.

```bash
docker-compose up --build
```

| Service  | URL                    | Notes                              |
|----------|------------------------|------------------------------------|
| Frontend | http://localhost:5173  | Vite dev server with HMR           |
| Backend  | http://localhost:5000  | Flask debug mode, reloads on save  |

- Edit anything in `frontend/src/` → browser updates instantly
- Edit `backend/app.py` → Flask restarts automatically

---

## How It Works

1. User types a hostname (e.g. `www.github.com`) in the browser
2. React sends `GET /api/traceroute?target=www.github.com` to the Flask backend
3. Flask runs `traceroute -I` (ICMP, falls back to UDP) on the server
4. Private/internal IPs on the first hop are resolved to the known server location (Ashburn, Virginia — AWS Lightsail us-east-1) rather than being sent to the geolocation API
5. All other hop IPs are geolocated via [ip-api.com](http://ip-api.com) (free, no key needed)
6. Hop data (IP, RTT, lat/lon, city, ISP) is returned as JSON
7. React renders the route as red lines on the NASA satellite map with animated hop markers and a hop table below

---

## Deploying to AWS Lightsail (us-east-1)

```bash
# On your Lightsail instance
git clone <your-repo>
cd tracert
cp ../mytracert/map.gif frontend/public/map.gif   # or transfer the file separately
docker-compose up -d
```

Open port 5173 in your Lightsail firewall rules, or put a reverse proxy (nginx/Caddy) in front and expose port 80/443.

The traceroute runs from the Lightsail instance's network, so routes will originate from Virginia. The first private-IP hop is automatically pinned to Ashburn, VA on the map. If you move to a different region, update `SERVER_GEO` at the top of `backend/app.py`.

### Firewall ports to open

| Port | Service             |
|------|---------------------|
| 5173 | Frontend (dev)      |
| 5000 | Backend API (optional, internal only) |

---

## Environment Variables

| Variable       | Default               | Description                                      |
|----------------|-----------------------|--------------------------------------------------|
| `VITE_API_URL` | `""` (same origin)    | Override API base URL if frontend/backend split across domains |

---

## Requirements

- Docker + Docker Compose
- The `NET_ADMIN` and `NET_RAW` capabilities are set in `docker-compose.yml` — required for raw socket access by `traceroute`
- The NASA `map.gif` is not committed to the repo; copy it from `mytracert/` as noted above

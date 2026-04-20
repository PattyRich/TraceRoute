import { useState, useRef } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "";

// Equirectangular projection — matches how Turtle used setworldcoordinates(-180,-90,180,90)
const W = 1440;
const H = 720;

function project(lat, lon) {
  const x = ((lon + 180) / 360) * W;
  const y = ((90 - lat) / 180) * H;
  return { x, y };
}

// Lat/lon grid lines identical to the Turtle coordinate system
const LON_LINES = Array.from({ length: 25 }, (_, i) => -180 + i * 15); // every 15°
const LAT_LINES = Array.from({ length: 13 }, (_, i) => -90 + i * 15);  // every 15°

function WorldMap({ hops }) {
  const geoHops = hops.filter(h => h.geo);

  return (
    <div style={{ position: "relative", width: "100%", lineHeight: 0, borderBottom: "1px solid #0e2040" }}>
      {/* NASA satellite map — place map.gif in frontend/public/ */}
      <img
        src="/map.gif"
        alt="World map"
        style={{ width: "100%", display: "block", userSelect: "none" }}
        draggable={false}
      />

      {/* SVG overlay — same coordinate space as the image */}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        xmlns="http://www.w3.org/2000/svg"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      >
        {/* ── Latitude lines (horizontal) ── */}
        {LAT_LINES.map(lat => {
          const { y } = project(lat, 0);
          const isEquator = lat === 0;
          const isTropic = lat === 23 || lat === -23;
          return (
            <line
              key={`lat-${lat}`}
              x1={0} y1={y} x2={W} y2={y}
              stroke={isEquator ? "#ffffff" : isTropic ? "#ffcc44" : "#4488aa"}
              strokeWidth={isEquator ? 0.8 : 0.4}
              opacity={isEquator ? 0.5 : isTropic ? 0.35 : 0.25}
              strokeDasharray={isEquator ? "none" : "6 4"}
            />
          );
        })}

        {/* ── Longitude lines (vertical) ── */}
        {LON_LINES.map(lon => {
          const { x } = project(0, lon);
          const isPrimeMeridian = lon === 0;
          return (
            <line
              key={`lon-${lon}`}
              x1={x} y1={0} x2={x} y2={H}
              stroke={isPrimeMeridian ? "#ffffff" : "#4488aa"}
              strokeWidth={isPrimeMeridian ? 0.8 : 0.4}
              opacity={isPrimeMeridian ? 0.5 : 0.25}
              strokeDasharray={isPrimeMeridian ? "none" : "6 4"}
            />
          );
        })}

        {/* ── Grid degree labels ── */}
        {LON_LINES.filter(l => l % 30 === 0 && l !== -180).map(lon => {
          const { x } = project(0, lon);
          return (
            <text key={`lonlbl-${lon}`} x={x + 2} y={H / 2 - 3}
              fill="#88bbcc" fontSize="9" opacity="0.6" fontFamily="monospace">
              {lon > 0 ? `${lon}°E` : lon < 0 ? `${Math.abs(lon)}°W` : "0°"}
            </text>
          );
        })}
        {LAT_LINES.filter(l => l % 30 === 0 && l !== -90 && l !== 90).map(lat => {
          const { y } = project(lat, 0);
          return (
            <text key={`latlbl-${lat}`} x={4} y={y - 3}
              fill="#88bbcc" fontSize="9" opacity="0.6" fontFamily="monospace">
              {lat > 0 ? `${lat}°N` : lat < 0 ? `${Math.abs(lat)}°S` : "0°"}
            </text>
          );
        })}

        {/* ── Route lines between hops ── */}
        {geoHops.length > 1 && geoHops.slice(0, -1).map((hop, i) => {
          const next = geoHops[i + 1];
          const p1 = project(hop.geo.lat, hop.geo.lon);
          const p2 = project(next.geo.lat, next.geo.lon);
          return (
            <line
              key={`route-${i}`}
              x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
              stroke="#ff3333"
              strokeWidth="2"
              opacity="0.85"
              strokeLinecap="round"
            >
              <animate
                attributeName="stroke-dashoffset"
                from="40" to="0"
                dur="1.5s" repeatCount="indefinite"
              />
            </line>
          );
        })}

        {/* ── Hop markers ── */}
        {geoHops.map((hop, i) => {
          const { x, y } = project(hop.geo.lat, hop.geo.lon);
          const isFirst = i === 0;
          const isLast = i === geoHops.length - 1;
          const color = isFirst ? "#00ccff" : isLast ? "#ff4444" : "#ff3333";
          return (
            <g key={`hop-${hop.hop}`}>
              {/* Outer pulse ring */}
              <circle cx={x} cy={y} r="10" fill="none" stroke={color} strokeWidth="1.2" opacity="0.35">
                <animate attributeName="r" values="6;14;6" dur="2s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.5;0;0.5" dur="2s" repeatCount="indefinite" />
              </circle>
              {/* Inner dot */}
              <circle cx={x} cy={y} r="4" fill={color} opacity="0.95" />
              {/* Hop number — right-aligned like original Turtle script */}
              <text
                x={x - 6} y={y - 7}
                fill={color}
                fontSize="11"
                fontFamily="'Courier New', monospace"
                fontWeight="bold"
                textAnchor="end"
                style={{ textShadow: "0 0 4px #000" }}
              >
                {hop.hop}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function HopRow({ hop }) {
  const hasGeo = !!hop.geo;
  return (
    <div className={`hop-row ${hasGeo ? "has-geo" : "no-geo"}`}>
      <span className="hop-num">{String(hop.hop).padStart(2, "0")}</span>
      <span className="hop-ip">{hop.ip || "* * *"}</span>
      <span className="hop-rtt">{hop.rtt}</span>
      {hasGeo && (
        <span className="hop-location">
          {[hop.geo.city, hop.geo.region, hop.geo.country].filter(Boolean).join(", ")}
          {hop.geo.isp && <span className="hop-isp"> · {hop.geo.isp}</span>}
        </span>
      )}
    </div>
  );
}

export default function App() {
  const [target, setTarget] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const runTrace = async () => {
    if (!target.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`${API_BASE}/api/traceroute?target=${encodeURIComponent(target.trim())}`);
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || "Traceroute failed");
      setResult(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleKey = (e) => { if (e.key === "Enter") runTrace(); };

  return (
    <div className="app">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=Rajdhani:wght@400;600;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: #050810; color: #c8e0ff; font-family: 'Share Tech Mono', monospace; min-height: 100vh; }
        .app { min-height: 100vh; display: flex; flex-direction: column; }

        .header { padding: 18px 32px; border-bottom: 1px solid #0e2040; display: flex; align-items: baseline; gap: 16px; }
        .header h1 { font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 26px; letter-spacing: 6px; color: #00ff88; text-shadow: 0 0 20px #00ff8866; }
        .header-sub { font-size: 11px; color: #2a4a6a; letter-spacing: 3px; text-transform: uppercase; }

        .input-bar { display: flex; align-items: center; gap: 12px; padding: 16px 32px; background: #070c18; border-bottom: 1px solid #0e2040; }
        .prompt-symbol { color: #00ff88; font-size: 18px; }
        .target-input { flex: 1; background: transparent; border: none; outline: none; color: #e0f0ff; font-family: 'Share Tech Mono', monospace; font-size: 16px; caret-color: #00ff88; }
        .target-input::placeholder { color: #1e3a5f; }
        .trace-btn { background: transparent; border: 1px solid #00ff88; color: #00ff88; font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 13px; letter-spacing: 3px; padding: 8px 20px; cursor: pointer; transition: all 0.2s; }
        .trace-btn:hover:not(:disabled) { background: #00ff8822; box-shadow: 0 0 16px #00ff8840; }
        .trace-btn:disabled { opacity: 0.4; cursor: not-allowed; border-color: #1e4030; color: #1e4030; }

        .status-bar { padding: 8px 32px; font-size: 11px; letter-spacing: 2px; display: flex; align-items: center; gap: 10px; }
        .blink { animation: blink 1s step-end infinite; }
        @keyframes blink { 50% { opacity: 0; } }
        .status-ok { color: #00ff88; }
        .status-err { color: #ff4466; }
        .status-loading { color: #ffaa00; }

        .hops-panel { flex: 1; padding: 16px 32px 32px; overflow-y: auto; }
        .hops-header { font-size: 10px; color: #1e3a5f; letter-spacing: 3px; text-transform: uppercase; padding-bottom: 8px; border-bottom: 1px solid #0e2040; margin-bottom: 8px; display: grid; grid-template-columns: 32px 145px 90px 1fr; gap: 12px; }
        .hop-row { display: grid; grid-template-columns: 32px 145px 90px 1fr; gap: 12px; padding: 6px 0; border-bottom: 1px solid #090f1c; font-size: 13px; align-items: center; transition: background 0.15s; }
        .hop-row:hover { background: #0a1428; }
        .hop-num { color: #1e4060; }
        .hop-ip { color: #00ccff; }
        .hop-rtt { color: #ffaa00; }
        .hop-location { color: #8ab0d0; font-size: 12px; }
        .hop-isp { color: #4a6a8a; }
        .no-geo .hop-ip { color: #2a4a6a; }
        .result-meta { padding: 8px 0 16px; font-size: 11px; color: #2a5a3a; letter-spacing: 1px; }
        .result-meta span { color: #00ff8880; margin-right: 4px; }
        .empty-state { display: flex; flex-direction: column; align-items: center; justify-content: center; flex: 1; gap: 8px; color: #0e2040; padding: 60px 32px; }
        .empty-state .big { font-size: 48px; opacity: 0.3; }
        .empty-state p { font-size: 12px; letter-spacing: 2px; }
      `}</style>

      <div className="header">
        <h1>TRACERT</h1>
        <span className="header-sub">Network Path Visualizer</span>
      </div>

      <div className="input-bar">
        <span className="prompt-symbol">›_</span>
        <input
          className="target-input"
          value={target}
          onChange={e => setTarget(e.target.value)}
          onKeyDown={handleKey}
          placeholder="enter hostname or ip address..."
          disabled={loading}
          spellCheck={false}
          autoComplete="off"
        />
        <button className="trace-btn" onClick={runTrace} disabled={loading || !target.trim()}>
          {loading ? <span className="blink">TRACING</span> : "TRACE"}
        </button>
      </div>

      <WorldMap hops={result?.hops ?? []} />

      {error && <div className="status-bar status-err"><span>✗</span> {error}</div>}
      {loading && <div className="status-bar status-loading"><span className="blink">◈</span> running traceroute to {target}…</div>}
      {result && !loading && <div className="status-bar status-ok"><span>✓</span> trace complete — {result.hops.filter(h => h.ip).length} hops resolved</div>}

      <div className="hops-panel">
        {result ? (
          <>
            <div className="result-meta">
              <span>TARGET</span>{result.target}&nbsp;&nbsp;
              <span>RESOLVED</span>{result.resolved_ip}&nbsp;&nbsp;
              <span>HOPS</span>{result.hops.length}
            </div>
            <div className="hops-header">
              <span>#</span><span>IP ADDRESS</span><span>RTT</span><span>LOCATION</span>
            </div>
            {result.hops.map((hop, i) => <HopRow key={i} hop={hop} />)}
          </>
        ) : !loading && !error ? (
          <div className="empty-state">
            <div className="big">◎</div>
            <p>ENTER A TARGET TO BEGIN TRACE</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

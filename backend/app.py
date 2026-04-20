from flask import Flask, jsonify, request
from flask_cors import CORS
import subprocess
import re
import requests
import socket

app = Flask(__name__)
CORS(app)

# Hardcoded geo for the server's first hop — AWS Lightsail us-east-1 (N. Virginia)
SERVER_GEO = {
    "lat":     37.9265,
    "lon":     -77.4931,
    "city":    "Ashburn",
    "region":  "Virginia",
    "country": "United States",
    "isp":     "Amazon Web Services",
    "org":     "AWS Lightsail",
}

def is_private_ip(ip):
    """Return True for RFC-1918 / loopback addresses."""
    private_patterns = [
        r"^10\.",
        r"^172\.(1[6-9]|2\d|3[01])\.",
        r"^192\.168\.",
        r"^127\.",
    ]
    return any(re.match(p, ip) for p in private_patterns)

def resolve_hostname(target):
    try:
        return socket.gethostbyname(target)
    except socket.gaierror:
        return None

def parse_traceroute(target):
    """Run traceroute (ICMP mode) and parse hops."""
    for cmd in [
        ["traceroute", "-I", "-n", "-q", "1", "-w", "5", "-m", "45", target],
        ["traceroute",       "-n", "-q", "1", "-w", "5", "-m", "45", target],
    ]:
        try:
            result = subprocess.run(
                cmd,
                capture_output=True, text=True, timeout=90
            )
            print(f"[traceroute] cmd={cmd}")
            print(f"[traceroute] stdout:\n{result.stdout}")
            print(f"[traceroute] stderr:\n{result.stderr}")

            if result.returncode not in (0, 1) and not result.stdout.strip():
                continue

            lines = result.stdout.strip().split("\n")
            hops = []
            for line in lines[1:]:  # skip header
                match = re.match(r"^\s*(\d+)\s+([\d.]+)\s+([\d.]+)\s*ms", line)
                star_match = re.match(r"^\s*(\d+)\s+\*", line)

                if match:
                    hops.append({
                        "hop": int(match.group(1)),
                        "ip":  match.group(2),
                        "rtt": f"{match.group(3)} ms",
                    })
                elif star_match:
                    hops.append({
                        "hop": int(star_match.group(1)),
                        "ip":  None,
                        "rtt": "*",
                    })

            if hops:
                return hops

        except FileNotFoundError:
            print("[traceroute] binary not found")
            return []
        except subprocess.TimeoutExpired:
            print("[traceroute] timeout")
            return []
        except Exception as e:
            print(f"[traceroute] error: {e}")
            return []

    return []

def geolocate_ip(ip):
    try:
        r = requests.get(
            f"http://ip-api.com/json/{ip}?fields=status,country,regionName,city,lat,lon,isp,org",
            timeout=5
        )
        data = r.json()
        print(data)
        if data.get("status") == "success":
            return {
                "lat":     data["lat"],
                "lon":     data["lon"],
                "city":    data.get("city", ""),
                "region":  data.get("regionName", ""),
                "country": data.get("country", ""),
                "isp":     data.get("isp", ""),
                "org":     data.get("org", ""),
            }
    except Exception as e:
        print(f"[geolocate] {ip}: {e}")
    return None

@app.route("/api/traceroute", methods=["GET"])
def traceroute():
    target = request.args.get("target", "").strip()
    if not target:
        return jsonify({"error": "No target provided"}), 400

    target = re.sub(r"^https?://", "", target).split("/")[0]

    resolved_ip = resolve_hostname(target)
    if not resolved_ip:
        return jsonify({"error": f"Could not resolve hostname: {target}"}), 400

    hops = parse_traceroute(target)
    results = []
    for hop in hops:
        if hop["ip"] and is_private_ip(hop["ip"]):
            # Replace private IP geo with the known server location
            hop["geo"] = SERVER_GEO
            hop["ip"] = "Internal"
        elif hop["ip"]:
            hop["geo"] = geolocate_ip(hop["ip"])
        else:
            hop["geo"] = None
        results.append(hop)

    return jsonify({
        "target":      target,
        "resolved_ip": resolved_ip,
        "hops":        results,
    })

@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"})

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)

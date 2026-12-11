#!/usr/bin/env bash
set -euo pipefail

MARIMOWIZ_HOME="${MARIMOWIZ_HOME:-$HOME/.marimowiz}"
APP_DIR="${MARIMOWIZ_HOME}/app"
REPO_URL="${MARIMOWIZ_REPO:-https://github.com/tjkirchmann/marimowiz.git}"
HUB_URL="${MARIMOWIZ_HUB_URL:-https://marimowiz.vercel.app}"

echo "==> Installing MarimoWiz into ${MARIMOWIZ_HOME}"

# Verify Node.js >= 20
if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js (>= 20) is required. Install Node 22+ and re-run." >&2
  exit 1
fi
NODE_BIN="$(command -v node)"
NODE_MAJOR="$("$NODE_BIN" -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Error: Node.js v20+ required (found $("$NODE_BIN" -v))." >&2
  exit 1
fi

# Create strict ~/.marimowiz directory layout (zero repo pollution)
mkdir -p "${MARIMOWIZ_HOME}/sessions" "${MARIMOWIZ_HOME}/cache/_audio"
chmod 700 "${MARIMOWIZ_HOME}" "${MARIMOWIZ_HOME}/sessions"

# Initialize ~/.marimowiz/config.json (0600) if not already present
CONFIG_FILE="${MARIMOWIZ_HOME}/config.json"
if [ ! -f "${CONFIG_FILE}" ]; then
  umask 077
  cat > "${CONFIG_FILE}" <<EOF
{
  "hub_url": "${HUB_URL}",
  "elevenlabs_api_key": "",
  "voice_id": "JBFqnCBsd6RMkjVDRZzb",
  "max_chars_budget": 25000,
  "chars_used": 0
}
EOF
  chmod 600 "${CONFIG_FILE}"
  echo "==> Created ${CONFIG_FILE} (0600)"
fi

# Clone or pull repository into ~/.marimowiz/app
if [ -d "${APP_DIR}/.git" ]; then
  echo "==> Updating existing installation in ${APP_DIR}"
  git -C "${APP_DIR}" pull --ff-only
else
  echo "==> Cloning ${REPO_URL} into ${APP_DIR}"
  git clone --depth 1 "${REPO_URL}" "${APP_DIR}"
fi

# Install dependencies & build MCP server + single-file Companion UI
echo "==> Installing and building mcp-server + companion UI..."
npm --prefix "${APP_DIR}/mcp-server" install --no-audit --no-fund
npm --prefix "${APP_DIR}/mcp-server/ui" install --no-audit --no-fund
npm --prefix "${APP_DIR}/mcp-server" run build:all

ENTRY_JS="${APP_DIR}/mcp-server/dist/index.js"

echo ""
echo "======================================================================"
echo " MarimoWiz installed successfully!"
echo "======================================================================"
echo ""
echo "ElevenLabs Voiceover (optional — silent 150 WPM timer works out of the box):"
echo "  1. Create a TTS-only API key with a Custom Credit Quota hard cap at https://elevenlabs.io/app/developers/api-keys"
echo "  2. Paste it into ${CONFIG_FILE} (\"elevenlabs_api_key\") or the top-right avatar popover in the MarimoWiz companion UI."
echo ""
echo "--- Codex Desktop (~/.codex/config.toml) ---"
cat <<EOF
[mcp_servers.marimowiz]
command = "${NODE_BIN}"
args = ["${ENTRY_JS}"]
startup_timeout_sec = 20
tool_timeout_sec = 600
EOF
echo ""
echo "--- Claude Desktop (claude_desktop_config.json) ---"
cat <<EOF
{
  "mcpServers": {
    "marimowiz": {
      "command": "${NODE_BIN}",
      "args": ["${ENTRY_JS}"]
    }
  }
}
EOF
echo ""
echo "--- Antigravity Desktop (MCP settings JSON) ---"
cat <<EOF
{
  "mcpServers": {
    "marimowiz": {
      "command": "${NODE_BIN}",
      "args": ["${ENTRY_JS}"]
    }
  }
}
EOF
echo ""
echo "Tip: Copy ${APP_DIR}/skills/marimowiz/SKILL.md into your agent skills folder for best Socratic + anti-slop lesson output."

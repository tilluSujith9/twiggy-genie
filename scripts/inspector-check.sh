#!/usr/bin/env bash
# Runs a full order through /mcp using the official MCP Inspector CLI as the client.
# Usage: scripts/inspector-check.sh [base_url]
set -euo pipefail
BASE=${1:-http://localhost:3000}
TOKEN=$(curl -s -X POST "$BASE/api/eval/token" -H 'content-type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}' | node -pe "JSON.parse(require('fs').readFileSync(0)).token")
mcp() { npx -y @modelcontextprotocol/inspector --cli "$BASE/mcp" --transport http --header "Authorization: Bearer $TOKEN" "$@"; }
field() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);const v=$1;console.log(typeof v==='string'?v:JSON.stringify(v))})"; }

echo "tools:            $(mcp --method tools/list | field 'j.tools.map(t=>t.name).join(", ")')"
echo "peanut dish:      $(mcp --method tools/call --tool-name add_to_cart --tool-arg dish_id=r04-d02 | field 'j.isError+" "+j.content[0].text')"
echo "fake confirm id:  $(mcp --method tools/call --tool-name place_order --tool-arg confirmation_id=cnf_fake | field 'j.isError+" "+j.content[0].text')"
echo "add masala dosa:  $(mcp --method tools/call --tool-name add_to_cart --tool-arg dish_id=r02-d01 --tool-arg quantity=2 | field '"total ₹"+j.structuredContent.total')"
CID=$(mcp --method tools/call --tool-name preview_order | field 'j.structuredContent.confirmation_id')
echo "preview:          $CID"
echo "place:            $(mcp --method tools/call --tool-name place_order --tool-arg confirmation_id=$CID | field 'j.structuredContent.order_id+" "+j.structuredContent.status')"
echo "reuse same id:    $(mcp --method tools/call --tool-name place_order --tool-arg confirmation_id=$CID | field 'j.content[0].text')"
echo "track latest:     $(mcp --method tools/call --tool-name track_order | field 'j.structuredContent.status')"

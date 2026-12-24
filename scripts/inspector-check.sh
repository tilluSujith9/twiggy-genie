#!/usr/bin/env bash
# Runs a full order through /mcp using the official MCP Inspector CLI as the client.
# Usage: scripts/inspector-check.sh [base_url]
set -euo pipefail
BASE=${1:-http://localhost:3000}
new_token() { curl -sS -X POST "$BASE/api/eval/token" -H 'content-type: application/json' -d "$1" | node -pe "JSON.parse(require('fs').readFileSync(0)).token"; }
TOKEN=$(new_token '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}')
# A second user with no restrictions, only used to find a peanut dish: search hides those from the first user.
OPEN_TOKEN=$(new_token '{"diet":"nonveg","allergens":[],"city":"Bengaluru","budget":500}')
mcp_as() { local token=$1; shift; npx -y @modelcontextprotocol/inspector --cli "$BASE/mcp" --transport http --header "Authorization: Bearer $token" "$@"; }
mcp() { mcp_as "$TOKEN" "$@"; }
field() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);const v=$1;console.log(typeof v==='string'?v:JSON.stringify(v))})"; }

# Dish ids depend on the seeded dataset, so look them up instead of hard-coding them.
DISH=$(mcp --method tools/call --tool-name search_restaurants --tool-arg max_price=200 --tool-arg limit=20 \
  | field '(j.structuredContent.results.find(r=>r.is_open&&r.matching_dishes.length)||{matching_dishes:[{dish_id:""}]}).matching_dishes[0].dish_id')
[ -n "$DISH" ] || { echo "No open restaurant found: run this during restaurant hours (IST) or set DEMO_IST_TIME." >&2; exit 1; }
PEANUT_DISH=""
for rid in $(mcp_as "$OPEN_TOKEN" --method tools/call --tool-name search_restaurants --tool-arg limit=20 \
  | field 'j.structuredContent.results.filter(r=>r.is_open).map(r=>r.restaurant_id).join(" ")'); do
  PEANUT_DISH=$(mcp_as "$OPEN_TOKEN" --method tools/call --tool-name get_menu --tool-arg restaurant_id="$rid" \
    | field '(j.structuredContent.dishes.find(d=>d.diet_type==="veg"&&d.allergens.includes("peanut"))||{dish_id:""}).dish_id')
  [ -z "$PEANUT_DISH" ] || break
done
[ -n "$PEANUT_DISH" ] || { echo "No vegetarian peanut dish found in an open restaurant." >&2; exit 1; }

echo "tools:            $(mcp --method tools/list | field 'j.tools.map(t=>t.name).join(", ")')"
echo "peanut dish:      $(mcp --method tools/call --tool-name add_to_cart --tool-arg dish_id="$PEANUT_DISH" | field 'j.isError+" "+j.content[0].text')"
echo "fake confirm id:  $(mcp --method tools/call --tool-name place_order --tool-arg confirmation_id=cnf_fake | field 'j.isError+" "+j.content[0].text')"
echo "add two of a dish: $(mcp --method tools/call --tool-name add_to_cart --tool-arg dish_id="$DISH" --tool-arg quantity=2 | field '"total ₹"+j.structuredContent.total')"
CID=$(mcp --method tools/call --tool-name preview_order | field 'j.structuredContent.confirmation_id')
echo "preview:          $CID"
echo "place:            $(mcp --method tools/call --tool-name place_order --tool-arg confirmation_id="$CID" | field 'j.structuredContent.order_id+" "+j.structuredContent.status')"
echo "reuse same id:    $(mcp --method tools/call --tool-name place_order --tool-arg confirmation_id="$CID" | field 'j.content[0].text')"
echo "track latest:     $(mcp --method tools/call --tool-name track_order | field 'j.structuredContent.status')"

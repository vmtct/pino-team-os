#!/usr/bin/env bash
set -euo pipefail
# PAP-1017: never fall back from an invalid greenfield receipt to legacy authority.
[ "$#" -eq 5 ] || { echo "CORE_AUTHORITY_HOLD: invalid request arity" >&2; exit 1; }
mode="$1"; shift
case "$mode" in
  LEGACY) exec bash scripts/assert-core-production-authority.sh "$@" ;;
  GREENFIELD_OPEN_20261208) exec node scripts/assert-greenfield-core-production-authority.mjs "$@" ;;
  *) echo "CORE_AUTHORITY_HOLD: unknown authority mode" >&2; exit 1 ;;
esac

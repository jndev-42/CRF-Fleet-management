#!/usr/bin/env bash
# Gabarit OpenBot (epic 4, Decision du 2026-12-12) : copié tel quel en .openbot/migrate.sh par ob-ci-init,
# contrôlé par ob-ci-check (identique au gabarit). Ne pas le retoucher à la main.
# La CI n'applique QUE les migrations du changement, jamais les autres migrations déjà dans le dépôt.
#
# Usage (depuis la racine du dépôt, historique complet : checkout fetch-depth 0) :
#   .openbot/migrate.sh pr <base.sha> <head.sha>    plage merge-base(base, head)..head de la PR
#                                                   (preview-db ; prod-migrate, déclencheur merged)
#   .openbot/migrate.sh push <before> <after>       plage before..after du push (prod-migrate, push)
#                                                   refus si before est vide, fait de zéros, absent de
#                                                   l'historique ou n'est pas un ancêtre de after
# Environnement (étape cfg de la CI, deploy.toml) : OB_MIGRATE (commande migrate), OB_MIGRATIONS ([db]
# migrations, glob relatif à la racine), OB_TOOL ([db] tool : files, drizzle ou prisma), OB_PROVIDER
# (turso ou neon), DATABASE_URL (et DATABASE_AUTH_TOKEN pour Turso), et les mêmes valeurs sous les noms
# que lit le projet ; OB_ENV_MIGRATE_URL et OB_ENV_TOKEN ([db] env_migrate_url et env_token de deploy.toml)
# nomment les variables par lesquelles le contrôle drizzle atteint la base (défaut DATABASE_URL,
# DATABASE_AUTH_TOKEN).
#
# Liste du changement : fichiers ajoutés ou modifiés de la plage qui suivent le glob, triés par chemin.
# Vide : migrate sauté. Sinon :
#   files    migrate reçoit la liste en arguments, et elle seule (et OB_MIGRATION_FILES, un chemin par
#            ligne) : l'exécutant du dépôt applique dans l'ordre ceux qui ne sont pas dans son journal.
#   drizzle  en attente = entrées de <dossier>/meta/_journal.json dont `when` dépasse max(created_at) de
#            __drizzle_migrations (Turso : API HTTP /v2/pipeline ; Neon : psql, drizzle.__drizzle_migrations ;
#            table absente : 0) ; fichier d'une entrée : <dossier>/<tag>.sql.
#   prisma   en attente = noms sous « … not yet been applied: » de `npx prisma migrate status` ;
#            fichier : <dossier>/<nom>/migration.sql ; toute autre anomalie (échec, dérive, migration
#            absente en local) : refus.
#   drizzle et prisma : un fichier de la liste modifié (une migration appliquée a changé) ou une migration
#   en attente hors de la liste : refus ; rien en attente : sauté (relance après une migration réussie) ;
#   sinon migrate est lancé sans argument.
# (<dossier> : début du glob sans caractère générique, ex. drizzle pour drizzle/*.sql.)
# Codes : 0 migrations du changement appliquées, ou rien à appliquer ; 3 refus (rien appliqué, une relance
# donnerait le même refus) ; 1 échec (migrate en échec, état de l'outil illisible : relançable).
set -euo pipefail

refuse() { echo "::error::migrate.sh : refus, rien appliqué : $*"; exit 3; }
fail() { echo "::error::migrate.sh : $*"; exit 1; }
say() { echo "migrate.sh : $*"; }

[ $# = 3 ] || refuse "usage : migrate.sh pr|push <base> <head> (reçu $# argument(s))"
mode=$1 from=$2 to=$3
glob=${OB_MIGRATIONS:-} tool=${OB_TOOL:-} migrate=${OB_MIGRATE:-}
[ -n "$glob" ] || refuse "[db] migrations absent de deploy.toml (glob des fichiers de migration)"
[ -n "$migrate" ] || refuse "[db] migrate absent de deploy.toml"
case $tool in files|drizzle|prisma) ;; *) refuse "[db] tool = \"$tool\" : files, drizzle ou prisma attendu" ;; esac
murl=${OB_ENV_MIGRATE_URL:-DATABASE_URL} mtok=${OB_ENV_TOKEN:-DATABASE_AUTH_TOKEN}
for n in "$murl" "$mtok"; do
  [[ $n =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || refuse "nom de variable de la base invalide : « $n » ([db] env_migrate_url, env_token)"
done

# --- plage du changement ---------------------------------------------------------------------------
commit() { git rev-parse -q --verify "$1^{commit}" 2>/dev/null; }
zeros() { [ -z "${1//0/}" ]; }   # vide ou fait de zéros
{ [ -n "$to" ] && ! zeros "$to"; } || refuse "plage inconnue : head vide"
head=$(commit "$to") || refuse "plage inconnue : $to absent de l'historique (checkout fetch-depth 0 ?)"
{ [ -n "$from" ] && ! zeros "$from"; } \
  || refuse "plage inconnue : base « $from » vide ou faite de zéros (premier push, branche créée) : migrations à appliquer à la main"
start=$(commit "$from") || refuse "plage inconnue : $from absent de l'historique (push forcé ? checkout fetch-depth 0 ?)"
case $mode in
  push)
    git merge-base --is-ancestor "$start" "$head" \
      || refuse "plage inconnue : $from n'est pas un ancêtre de $to (push forcé) : migrations à appliquer à la main"
    base=$start ;;
  pr)
    base=$(git merge-base "$start" "$head") || refuse "plage inconnue : aucun ancêtre commun entre $from et $to"
    [ "$base" != "$head" ] || [ "$start" = "$head" ] \
      || refuse "plage inconnue : $to est déjà contenu dans $from (merge-base = head) : migrations à appliquer à la main" ;;
  *) refuse "mode « $mode » : pr ou push attendu" ;;
esac

# --- liste du changement -----------------------------------------------------------------------------
raw=$(mktemp)
git -c core.quotePath=false diff --name-status -z --no-renames --diff-filter=AM "$base" "$head" -- ":(glob)$glob" > "$raw" \
  || { rm -f "$raw"; fail "git diff $base $head illisible"; }
files=() modified=()
while IFS= read -r -d '' st && IFS= read -r -d '' path; do
  files+=("$path"); [ "$st" != M ] || modified+=("$path")
done < "$raw"
rm -f "$raw"
if [ ${#files[@]} = 0 ]; then
  say "aucune migration dans le changement (${base:0:7}..${head:0:7}, $glob) : migrate sauté"
  exit 0
fi
sorted=$(printf '%s\n' "${files[@]}" | LC_ALL=C sort)
files=(); while IFS= read -r path; do files+=("$path"); done <<<"$sorted"
say "migrations du changement (${base:0:7}..${head:0:7}, $glob) :"
printf '  %s\n' "${files[@]}"

run() {  # migrate, avec ses arguments ; échec : relançable
  local rc=0
  bash -euo pipefail -c "$migrate \"\$@\"" migrate "$@" || rc=$?
  [ $rc = 0 ] || fail "migrate en échec (code $rc)"
}

if [ "$tool" = files ]; then
  OB_MIGRATION_FILES=$sorted; export OB_MIGRATION_FILES
  run "${files[@]}"
  say "migrate lancé sur les ${#files[@]} migration(s) du changement"
  exit 0
fi

# --- drizzle, prisma : l'outil applique ce qu'il juge en attente ; en attente ⊆ liste, sinon refus ----------
[ ${#modified[@]} = 0 ] || refuse "migration(s) déjà dans la base du changement modifiée(s), que $tool ne rejoue pas : ${modified[*]}"
dir=""
IFS=/ read -r -a parts <<<"$glob"
for p in "${parts[@]}"; do
  case $p in *'*'*|*'?'*|*'['*) break ;; esac
  dir=${dir:+$dir/}$p
done
[ "$dir" != "$glob" ] || dir=$(dirname "$glob")
pending=()
case $tool in
  drizzle)
    journal=$dir/meta/_journal.json
    [ -f "$journal" ] || refuse "$journal absent : migrations en attente de drizzle inconnues"
    # la base cible, jamais un repli (localhost…) : la variable nommée par OB_ENV_MIGRATE_URL doit être posée
    [ -n "${!murl:-}" ] || fail "$murl vide : base cible inconnue ([db] env_migrate_url)"
    case ${OB_PROVIDER:-} in
      turso)
        host=${!murl:-}; host=${host#*://}; host=${host%%[/?]*}
        [ -n "$host" ] || fail "$murl sans hôte"
        tq() {  # requête SQL → première colonne de chaque ligne (null : vide) ; table absente : rien
          local res code body
          res=$(mktemp)
          body=$(jq -nc --arg q "$1" '{requests: [{type: "execute", stmt: {sql: $q}}, {type: "close"}]}')
          code=$(curl -sS -o "$res" -w '%{http_code}' -X POST -H "Authorization: Bearer ${!mtok:-}" \
                   -H 'Content-Type: application/json' --data "$body" "https://$host/v2/pipeline") || code=000
          [ "$code" = 200 ] || { rm -f "$res"; echo "HTTP $code"; return 1; }
          jq -r '.results[0] as $r
                 | if $r.type == "ok" then ($r.response.result.rows[] | .[0] | if .type == "null" then "" else (.value | tostring) end)
                   elif ($r.error.message // "" | test("no such table")) then empty
                   else error("réponse inattendue") end' "$res" 2>/dev/null || { rm -f "$res"; echo "réponse inattendue"; return 1; }
          rm -f "$res"
        }
        max=$(tq "SELECT MAX(created_at) FROM __drizzle_migrations") || fail "table __drizzle_migrations illisible ($max)"
        max=${max%%.*}; max=${max:-0}
        hashes_of() { tq "SELECT hash FROM __drizzle_migrations"; } ;;
      neon)
        q() { psql -X -A -t -q -v ON_ERROR_STOP=1 "${!murl:-}" -c "$1"; }
        exists=$(q "SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL") || fail "psql : base illisible"
        case $exists in
          t) max=$(q "SELECT COALESCE(MAX(created_at), 0) FROM drizzle.__drizzle_migrations") || fail "psql : drizzle.__drizzle_migrations illisible"
             hashes_of() { q "SELECT hash FROM drizzle.__drizzle_migrations"; } ;;
          f) max=0; hashes_of() { :; } ;;
          *) fail "psql : réponse inattendue ($exists)" ;;
        esac ;;
      *) refuse "provider « ${OB_PROVIDER:-} » : turso ou neon attendu" ;;
    esac
    [[ $max =~ ^[0-9]+$ ]] || fail "max(created_at) de drizzle illisible (« $max »)"
    say "drizzle : dernière migration appliquée à $max"
    tags=$(jq -r --argjson max "$max" '.entries[] | select(.when > $max) | .tag' "$journal") \
      || refuse "$journal illisible"
    while IFS= read -r t; do [ -z "$t" ] || pending+=("$dir/$t.sql"); done <<<"$tags"
    # chaque migration de la liste a son entrée au journal ; si elle n'est pas en attente (when <= max : branches
    # parallèles), drizzle ne l'appliquera jamais : son sha256 (contenu du fichier, comme drizzle) doit être
    # dans la colonne hash de la table, sinon refus
    applied=()
    for f in "${files[@]}"; do
      t=${f#"$dir"/}; t=${t%.sql}
      w=$(jq -r --arg t "$t" '[.entries[] | select(.tag == $t)][0].when // empty' "$journal") || refuse "$journal illisible"
      [ "$dir/$t.sql" = "$f" ] && [ -n "$w" ] || refuse "$f sans entrée dans $journal : drizzle ne l'appliquerait pas"
      [[ $w =~ ^[0-9]+$ ]] || refuse "$journal : when de $t illisible (« $w »)"
      [ "$w" -gt "$max" ] || applied+=("$f")
    done
    if [ ${#applied[@]} -gt 0 ]; then
      hashes=$(hashes_of) || fail "colonne hash de la table de drizzle illisible"
      for f in "${applied[@]}"; do
        h=$({ if command -v sha256sum >/dev/null; then sha256sum "$f"; else shasum -a 256 "$f"; fi; } | cut -d' ' -f1)
        grep -qxF -- "$h" <<<"$hashes" \
          || refuse "$f : when ≤ $max, drizzle ne l'appliquerait jamais, et son sha256 n'est pas dans la table (branches parallèles ?) : à appliquer à la main"
      done
      say "drizzle : déjà appliquées (sha256 dans la table) : ${applied[*]}"
    fi ;;
  prisma)
    rc=0; out=$(npx prisma migrate status 2>&1) || rc=$?
    printf '%s\n' "$out" | sed 's/^/  prisma : /'
    # la liste des migrations en attente à part : un nom de migration n'est pas une anomalie
    names=$(awk '/not yet been applied:[[:space:]]*$/ {on = 1; next} on && /^[[:space:]]*$/ {exit} on {print}' <<<"$out")
    rest=$(awk '/not yet been applied:[[:space:]]*$/ {on = 1; print; next} on && /^[[:space:]]*$/ {on = 0} !on {print}' <<<"$out")
    if grep -qiE 'failed|missing from the local|different|drift' <<<"$rest"; then
      refuse "prisma migrate status signale une anomalie (échec, dérive ou migration absente en local)"
    elif [ $rc = 0 ] && grep -qi 'up to date' <<<"$rest"; then
      :
    elif grep -qE 'not yet been applied:[[:space:]]*$' <<<"$out"; then
      while IFS= read -r n; do n=$(printf '%s' "$n" | tr -d '[:space:]'); [ -z "$n" ] || pending+=("$dir/$n/migration.sql"); done <<<"$names"
      [ ${#pending[@]} -gt 0 ] || fail "prisma migrate status : liste des migrations en attente vide ou illisible"
    else
      fail "sortie de prisma migrate status non reconnue (code $rc)"
    fi ;;
esac

intruders=()
for p in ${pending[@]+"${pending[@]}"}; do
  grep -qxF -- "$p" <<<"$sorted" || intruders+=("$p")
done
[ ${#intruders[@]} = 0 ] \
  || refuse "migration(s) en attente pour $tool hors du changement, jamais appliquées par la CI : ${intruders[*]}"
if [ ${#pending[@]} = 0 ]; then
  say "aucune migration en attente pour $tool (déjà appliquées) : migrate sauté"
  exit 0
fi
say "en attente pour $tool, toutes dans le changement : ${pending[*]}"
run
say "migrate lancé ($tool, ${#pending[@]} migration(s) du changement)"

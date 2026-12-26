#!/usr/bin/env bash
# Manage the two 3-node networks. Usage: ./net.sh <command> [pow|clique] [node]
set -euo pipefail
cd "$(dirname "$0")"
export MSYS_NO_PATHCONV=1 # Git Bash on Windows must not translate the paths inside the containers

NODES="university ministry verifier"
IMAGE=ethereum/client-go:v1.11.6

usage() {
  cat <<'EOF'
./net.sh setup                    create the missing accounts and the Clique genesis
./net.sh up      <pow|clique>     start the 3 nodes and connect them
./net.sh status  <pow|clique>     peers, block number and block hash of each node
./net.sh roles   <pow|clique>     who produced the latest blocks
./net.sh console <pow|clique> <node>
./net.sh stop    <pow|clique> <node>   stop one node
./net.sh start   <pow|clique> <node>   restart it and reconnect it to the others
./net.sh split   <pow|clique> <node>   cut one node off from the two others (partition)
./net.sh join    <pow|clique>     reconnect all the nodes
./net.sh down    <pow|clique>     stop the nodes, keep the chain
./net.sh reset   <pow|clique>     stop the nodes and delete the chain
EOF
  exit 1
}

compose() { docker compose --env-file "$NET/settings.env" -f compose.yml "$@"; }
js() { docker exec "$NET-$1" geth --exec "$2" attach /data/geth.ipc; }

new_account() { # folder
  mkdir -p "$1"
  (umask 077; openssl rand -hex 24 > "$1/password")
  docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/$1:/s" $IMAGE \
    account new --datadir /tmp/d --keystore /s/keystore --password /s/password >/dev/null
  echo "0x$(basename "$1"/keystore/UTC* | sed 's/.*--//')" > "$1/address"
}

setup() { # safe to run again: only creates what is missing
  mkdir -p secrets
  for a in $NODES issuer admin; do
    [ -f "secrets/$a/address" ] || { new_account "secrets/$a"; echo "$a $(cat "secrets/$a/address")"; }
  done
  [ -f clique/genesis.json ] && return
  signers=$(for n in $NODES; do sed 's/^0x//' "secrets/$n/address"; done | sort | tr -d '\n')
  issuer=$(sed 's/^0x//' secrets/issuer/address)
  sed -e "s/__SIGNERS__/$signers/" -e "s/__ISSUER__/$issuer/" \
    clique/genesis.template.json > clique/genesis.json
}

enode() { # address of a node inside the Docker network
  ip=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$NET-$1")
  js "$1" admin.nodeInfo.enode | tr -d '"' | sed "s/@[^:]*:/@$ip:/"
}

split() { # remove the links between node $1 and the others, on both sides
  alone=$(enode "$1")
  for n in $NODES; do
    [ "$n" = "$1" ] && continue
    other=$(enode "$n")
    # Repeated, because the other side may dial again before it has removed the link too.
    for _ in 1 2 3; do
      js "$1" "admin.removePeer('$other')" >/dev/null
      js "$n" "admin.removePeer('$alone')" >/dev/null
    done
  done
}

wait_ready() { # node. A node that crashes at the start must not block this script for ever
  for _ in $(seq 60); do
    js "$1" net.version >/dev/null 2>&1 && return
    [ "$(docker inspect -f '{{.State.Running}}' "$NET-$1")" = true ] || break
    sleep 1
  done
  echo "$NET-$1 does not answer. Its last messages:" >&2
  docker logs --tail 5 "$NET-$1" >&2
  exit 1
}

connect() { # link every pair of running nodes with admin.addPeer
  running=
  for n in $NODES; do
    [ "$(docker inspect -f '{{.State.Running}}' "$NET-$n")" = true ] || continue
    running="$running $n"
    wait_ready "$n"
  done
  for a in $running; do
    address=$(enode "$a")
    for b in $running; do
      [ "$a" = "$b" ] || js "$b" "admin.addPeer('$address')" >/dev/null
    done
  done
}

status() {
  low=
  for n in $NODES; do
    h=$(js "$n" eth.blockNumber)
    if [ -z "$low" ] || [ "$h" -lt "$low" ]; then low=$h; fi
  done
  for n in $NODES; do
    echo "== $NET-$n"
    echo "admin.peers       $(js "$n" 'admin.peers.map(function(p){return p.name.split("/")[1]+" "+p.network.remoteAddress.split(":")[0]}).join(", ")' | tr -d '"')"
    echo "eth.blockNumber   $(js "$n" eth.blockNumber)"
    echo "hash of block $low  $(js "$n" "eth.getBlock($low).hash" | tr -d '"')"
  done
}

roles() {
  names=
  for n in $NODES; do names="$names'$(cat "secrets/$n/address")':'$n',"; done
  if [ "$NET" = pow ]; then
    for n in $NODES; do echo "$n: eth.mining = $(js "$n" eth.mining)"; done
    who='eth.getBlock(i).miner'
  else
    echo "clique.getSigners():"
    js verifier 'clique.getSigners().join("\n")' | tr -d '"' | sed 's/\\n/\
/g'
    who='clique.getSigner(eth.getBlock(i).hash)'
  fi
  js verifier "(function(){var N={$names},o=[],h=eth.blockNumber;for(var i=Math.max(1,h-8);i<=h;i++)o.push('block '+i+'  '+N[$who]);return o.join(';')})()" | tr -d '"' | tr ';' '\n'
}

CMD=${1:-}; NET=${2:-}
[ "$CMD" = setup ] && { setup; exit; }
case "$NET" in pow|clique) ;; *) usage ;; esac
case "$CMD" in
  up) setup; compose up -d; connect ;;
  status) status ;;
  roles) roles ;;
  console) docker exec -it "$NET-${3:?node name}" geth attach /data/geth.ipc ;;
  stop) docker stop "$NET-${3:?node name}" ;;
  start) docker start "$NET-${3:?node name}"; connect ;;
  split) split "${3:?node name}" ;;
  join) connect ;;
  down) compose down ;;
  reset) compose down -v ;;
  *) usage ;;
esac

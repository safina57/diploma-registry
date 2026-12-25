#!/bin/sh
# Runs inside each container: initialise the chain once, then start Geth.
set -e

if [ ! -d /data/geth/chaindata ]; then
  geth --datadir /data init /genesis.json
fi

SEALER=$(cat /secrets/address)

# --http.vhosts refuses requests made for another host name. Without it, a web page could reach the node of a
# visitor through DNS rebinding and use the unlocked sealing account.
set -- --datadir /data --networkid "$CHAIN_ID" --identity "$NODE" \
  --syncmode full --nodiscover \
  --http --http.addr 0.0.0.0 --http.vhosts localhost --http.api eth,net,web3

if [ "$NETWORK" = pow ]; then
  # University and Ministry mine with one thread. The Verifier only follows.
  if [ "$NODE" != verifier ]; then
    set -- "$@" --mine --miner.threads 1 --miner.etherbase "$SEALER" --ethash.dagdir /data/ethash
  fi
else
  # Clique: all three nodes are signers, so each one unlocks its sealing account.
  set -- "$@" --mine --miner.etherbase "$SEALER" --keystore /secrets/keystore \
    --unlock "$SEALER" --password /secrets/password --allow-insecure-unlock
fi

exec geth "$@"

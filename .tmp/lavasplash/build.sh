# Type-check and build the wasm from the tree as it is.
. "$HOME/.cargo/env"; (cd app && node_modules/.bin/tsc --noEmit | head -20); npm run build:sim 2>&1 | grep -E "^(warning|error)|Finished|-->" | head

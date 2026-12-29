#!/bin/zsh
set -eu
cd "${0:A:h}"
./projet build
open -a Safari "$PWD/dist/index.html"

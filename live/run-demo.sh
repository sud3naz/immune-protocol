#!/bin/bash
set -eu
node contestants.mjs
for i in 1 2; do
 node examiner.mjs "$i" 50 & ex=$!
 node contender.mjs "$i" knn & kn=$!
 node contender.mjs "$i" allow & al=$!
 wait "$ex"; wait "$kn"; wait "$al"
done

#!/bin/zsh
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
echo "仅在可信局域网使用。请将终端显示的完整局域网链接私下提供给参与者。"
echo "按 Control+C 停止接收。"
node server.mjs --lan


#!/bin/bash
exec /opt/homebrew/bin/serve -s /Users/samjarman/TherapyVoice/pwa/dist -l 443 \
  --ssl-cert /Users/samjarman/TherapyVoice/certs/server.crt \
  --ssl-key /Users/samjarman/TherapyVoice/certs/server.key

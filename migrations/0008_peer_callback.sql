-- Round 27: Bidirectional Guest -> Host Peer A2A decision callback columns

ALTER TABLE peer_proposals ADD COLUMN callback_url TEXT;
ALTER TABLE peer_proposals ADD COLUMN callback_secret TEXT;

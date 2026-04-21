import pgnParser from 'pgn-parser';

self.onmessage = (e: MessageEvent<{ pgn: string }>) => {
  try {
    const result = pgnParser.parse(e.data.pgn);
    self.postMessage({ success: true, result });
  } catch (err: any) {
    self.postMessage({ success: false, error: err.message });
  }
};

import { Share } from 'react-native';

export function formatTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString();
}

export function shareText(message: string) {
  void Share.share({ message });
}

export function byteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code < 0xdc00) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

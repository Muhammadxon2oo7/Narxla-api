import { crc32 } from "node:zlib";

/** Siqilmagan ZIP: kengaytma bir necha kilobayt, buning uchun alohida kutubxona kerak emas. */
export function zip(files: { name: string; data: Buffer }[]): Buffer {
  const body: Buffer[] = [];
  const index: Buffer[] = [];
  let at = 0;
  for (const { name, data } of files) {
    const title = Buffer.from(name);
    // Umumiy maydonlar: versiya, bayroq (UTF-8), usul, vaqt, sana (1980-01-01), CRC, hajmlar, nom uzunligi.
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(0x0800, 2);
    common.writeUInt16LE(0x21, 8);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(title.length, 22);
    body.push(Buffer.from("PK\x03\x04", "latin1"), common, title, data);
    const rest = Buffer.alloc(14);
    rest.writeUInt32LE(at, 10);
    index.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), common, rest, title);
    at += 4 + common.length + title.length + data.length;
  }
  const list = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", "latin1");
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...body, list, end]);
}

export function rotatingStore(files) {
  let current = null;
  const read = async () => {
    const candidates = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file.exists) continue;
      const text = await file.text();
      try {
        const parsed = JSON.parse(text);
        const entry = i === 2 ? { book: parsed, version: 0 } : parsed;
        if (
          Number.isSafeInteger(entry.version) &&
          Array.isArray(entry.book.recipes)
        )
          candidates.push({ ...entry, i });
      } catch {}
    }
    return candidates.sort((a, b) => b.version - a.version);
  };
  return {
    async load() {
      const records = await read();
      current = records[0] || null;
      if (!current && files.some((f) => f.exists))
        throw Error("Não foi possível ler o livro.");
      return current?.book || null;
    },
    async previous() {
      return (await read())[1]?.book || null;
    },
    async save(book) {
      const i = current?.i === 0 ? 1 : 0,
        version = (current?.version || 0) + 1;
      const encoded = JSON.stringify({ version, book });
      await files[i].write(encoded);
      if ((await files[i].text()) !== encoded)
        throw Error("Gravação incompleta.");
      current = { i, version, book };
    },
  };
}

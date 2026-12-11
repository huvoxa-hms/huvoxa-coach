"use client";
import { useState } from "react";

/** A book cover from Open Library. If there is none, a designed cover with the title is shown instead. */
export default function BookCover({ title, author, isbn }: { title: string; author: string; isbn: string | null }) {
  const [ok, setOk] = useState(!!isbn);
  return (
    <div className="ca-cover">
      <div className="ca-cover-fb"><b>{title}</b><small>{author}</small></div>
      {ok && isbn ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`} alt={`Cover of ${title}`} onError={() => setOk(false)} /> : null}
    </div>
  );
}

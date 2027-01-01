import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

// Signed-in screens, left out of the visit count. Home can't be listed: its address is "/", and the
// script would read that as every page.
const PRIVATE = '/admin /budget /categories /category /more /net-worth /recurring /rules /settings /spending /transaction /transactions';

/** The HTML around every web page. It only runs at build time, and phone builds don't have it. */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <ScrollViewStyleReset />
        {/* Counts page views and clicks on anything with a `count` name, without cookies. */}
        <script defer src="https://admin.kshitijstudio.com/count.js" data-skip={PRIVATE} />
      </head>
      <body>{children}</body>
    </html>
  );
}

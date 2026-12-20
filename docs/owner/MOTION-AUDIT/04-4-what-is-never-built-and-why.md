# 4. What is never built, and why

| Never | Why |
|---|---|
| Bouncing or pulsing buttons | They pull the eye away from reading and make anxious visitors feel pushed. |
| Endless loops (a spinning badge, a floating photo) | Movement that starts by itself and never stops can break WCAG 2.2.2 (Pause, Stop, Hide) and distracts people with attention difficulties. |
| Parallax (the background moving at another speed from the text) | It can cause dizziness and nausea (vestibular disorders). WCAG 2.3.3 asks that movement caused by scrolling can be switched off. |
| Numbers that count up | The reader cannot read the figure until it stops, and a figure that is still changing may be read wrong by a screen reader. |
| Text that types itself | Slow to read, repeats every visit, hard for screen readers. |
| Taking over the scroll (snap-scrolling, scroll that fights the visitor's hand) | People lose control of their own screen, and keyboard and assistive-technology users get stuck. |

Everything that is built also obeys WCAG 2.3.3 (the visitor's own "reduce motion" setting is honored) and avoids flashing (WCAG 2.3.1).

Since RS-ANIM-03..05 the «Κίνηση» panel can set some of these for one element (a pulse, a bounce, an endless pulse on hover, a parallax). None is ever a default: a new site starts at «Ήρεμη» with no per-element motion, each of them is labeled «Παιχνιδιάρικο» or «Κίνδυνος αναλαμπής» in the panel, and publishing warns about them on a doctor's site (§6, «Publish checks»). The rest of this table stays never built: counting numbers, typing text and scroll hijacking have no effect in the panel.

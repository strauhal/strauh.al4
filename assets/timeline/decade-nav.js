document.addEventListener('DOMContentLoaded', () => {
    const desktop = matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)');
    const gallery = document.getElementById('gallery-content');
    const nav = document.createElement('nav');
    nav.className = 'art-decade-nav';
    nav.hidden = true;

    let sections = [];
    let currentSection;
    let scrollFrame;

    function artworkYear(title) {
        // A date in parentheses usually describes the work. Other years may be in its title.
        const dates = [...title.matchAll(/\(([^()]*)\)/g)].reverse();
        for (const [, date] of dates) {
            const match = date.match(/^(?:(?:c(?:a|irca)?\.?|~)\s*)?((?:1\d|20)\d{2})(s)?\b/i);
            if (match) {
                // A bare label like "(1800s)" can refer to the whole century.
                return match[2] && Number(match[1]) % 100 === 0 ? null : Number(match[1]);
            }
        }

        const year = title.match(/\b(?:1\d|20)\d{2}\b(?!\.\d)(?![^()]*\))/g)?.at(-1);
        return year ? Number(year) : null;
    }

    function buildSections() {
        sections = [...gallery.querySelectorAll(':scope > h2')].map(heading => {
            const century = Number(heading.id.match(/^(\d{2}00)s$/)?.[1]);
            const decades = new Map();

            // Each heading's artwork listings continue until the next heading.
            for (let block = heading.nextElementSibling;
                century && block && block.tagName !== 'H2'; block = block.nextElementSibling) {
                for (const link of block.querySelectorAll('a[href]')) {
                    if (!/\.(?:avif|gif|jpe?g|png|webp)(?:\?|$)/i.test(link.href)) continue;
                    const title = link.textContent.trim().replaceAll('_', ' ');
                    const year = artworkYear(title);
                    if (year < century || year >= century + 100) continue;
                    const decade = Math.floor(year / 10) * 10;
                    if (!decades.has(decade)) decades.set(decade, []);
                    decades.get(decade).push({ link, title, year });
                }
            }

            const marks = [...decades.keys()].sort((a, b) => a - b).map(decade => {
                const entries = decades.get(decade).sort((a, b) => a.year - b.year);
                const target = entries[0].link;
                target.id ||= `art-decade-${decade}`;

                const mark = document.createElement('a');
                mark.className = 'art-decade-mark art-paragraph-text';
                mark.textContent = `${decade}s`;
                mark.href = `#${target.id}`;
                mark.setAttribute('aria-label', `Jump to the ${decade}s`);

                const preview = document.createElement('span');
                preview.className = 'art-decade-preview art-paragraph-text';
                preview.setAttribute('aria-hidden', 'true');
                const label = document.createElement('span');
                label.className = 'art-decade-preview-title';
                label.textContent = `${decade}s`;
                preview.append(label);

                const titles = [...new Set(entries.map(entry => entry.title))];
                preview.append(titles.slice(0, 3).join(' · '));
                mark.append(preview);
                return mark;
            });

            return { heading, marks };
        });

        currentSection = undefined;
        updateSection();
    }

    function updateSection() {
        let section = sections[0] ?? null;
        for (const candidate of sections) {
            if (candidate.heading.getBoundingClientRect().top > 1) break;
            section = candidate;
        }

        if (section === currentSection) return;
        currentSection = section;
        nav.replaceChildren(...(section?.marks ?? []));
        nav.hidden = !section?.marks.length;
        if (section) nav.setAttribute('aria-label', `Decades in the ${section.heading.textContent.trim()}`);
    }

    function scheduleUpdate() {
        if (scrollFrame !== undefined) return;
        scrollFrame = requestAnimationFrame(() => {
            scrollFrame = undefined;
            updateSection();
        });
    }

    const observer = new MutationObserver(buildSections);

    function syncDesktop() {
        if (desktop.matches) {
            document.body.insertBefore(nav, gallery);
            buildSections();
            observer.observe(gallery, { childList: true });
            window.addEventListener('scroll', scheduleUpdate, { passive: true });
            window.addEventListener('resize', scheduleUpdate);
        } else {
            observer.disconnect();
            window.removeEventListener('scroll', scheduleUpdate);
            window.removeEventListener('resize', scheduleUpdate);
            cancelAnimationFrame(scrollFrame);
            scrollFrame = undefined;
            sections = [];
            nav.remove();
        }
    }

    desktop.addEventListener('change', syncDesktop);
    syncDesktop();
});

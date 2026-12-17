(() => {
    const records = new Map(Object.entries(window.artworkCatalog ?? {}).map(([key, record]) => [
        new URL(key, document.baseURI).href, record,
    ]));
    delete window.artworkCatalog;

    window.initArtworkInfo = ({ gallery, img, selector, showImage, hideImage, hoverDelay }) => {
        if (!gallery) return null;
        const roomForPanel = matchMedia('(min-width: 840px)');
        const desktopPointer = matchMedia('(any-hover: hover), (any-pointer: fine)');
        let mouseSeen = false;
        const enabled = () => roomForPanel.matches && (desktopPointer.matches || mouseSeen);
        const panel = document.createElement('span');
        panel.className = 'artwork-info art-paragraph-text';
        panel.hidden = true;
        panel.setAttribute('role', 'region');
        panel.setAttribute('aria-label', 'Artwork information');
        const title = document.createElement('span');
        title.className = 'artwork-info-title';
        const details = document.createElement('span');
        details.className = 'artwork-info-details';
        panel.append(title, details);

        const label = link => link.textContent.trim().replace(/\s+/g, ' ');
        let active;
        let hovered;
        let focused;
        let hoverTimer;
        let leaveTimer;
        let nearbyLinks = [];
        let descriptionNode;
        let fullDescription = '';

        function showDetails(record) {
            details.replaceChildren();
            descriptionNode = null;
            fullDescription = '';
            const facts = record?.facts.filter(value => typeof value === 'string' && value.trim()) ?? [];
            if (!facts.length && !record?.description) {
                panel.hidden = true;
                return;
            }
            if (record.title) title.textContent = record.title;
            for (const value of facts) {
                const fact = document.createElement('span');
                fact.textContent = value;
                details.append(fact);
            }
            const source = document.createElement('a');
            source.href = record.url;
            source.textContent = record.museum;
            details.append(source);

            const biography = record.artistBiography;
            if (record.description || biography) {
                const description = document.createElement('span');
                description.className = 'artwork-info-description';
                fullDescription = [record.description, biography?.text].filter(Boolean).join(' ');
                descriptionNode = document.createTextNode(fullDescription);
                description.append(descriptionNode);
                if (record.descriptionLicense) {
                    const license = document.createElement('a');
                    license.href = record.descriptionLicense;
                    license.textContent = 'CC BY 4.0';
                    description.append(' ', license);
                }
                if (biography) {
                    const biographySource = document.createElement('a');
                    biographySource.href = biography.url;
                    biographySource.textContent = 'Artist biography';
                    description.append(' ', biographySource);
                }
                details.append(description);
            }
            position();
        }

        function position() {
            if (!active) return;
            if (!details.hasChildNodes() || !img.complete || !img.naturalWidth || img.style.display === 'none' || img.src !== active.href) {
                panel.hidden = true;
                return;
            }
            const { top, height } = img.getBoundingClientRect();
            const inset = 12;
            const viewportHeight = window.innerHeight;
            const desktopWidth = document.documentElement.clientWidth;
            const navigator = document.querySelector('.art-decade-nav:not([hidden])');
            const sidebarLeft = navigator?.getBoundingClientRect().left;
            const rightLimit = (sidebarLeft || desktopWidth - (desktopWidth > 900 ? 64 : 0)) - inset;
            const availableHeight = viewportHeight - inset * 2;
            const preferredTop = () => Math.max(inset, Math.min(top + height * .64 - panel.offsetHeight / 2,
                viewportHeight - inset - panel.offsetHeight));

            panel.hidden = false;
            if (descriptionNode && descriptionNode.data !== fullDescription) descriptionNode.data = fullDescription;
            panel.style.width = '276px';

            // Use the ends of the rendered links rather than the width of their paragraph.
            const overlapTop = preferredTop();
            const overlapBottom = overlapTop + panel.offsetHeight;
            let first = 0;
            let last = nearbyLinks.length;
            while (first < last) {
                const middle = Math.floor((first + last) / 2);
                if (nearbyLinks[middle].getBoundingClientRect().bottom <= overlapTop) first = middle + 1;
                else last = middle;
            }
            let linksRight = desktopWidth * .51;
            for (let i = first; i < nearbyLinks.length; i++) {
                const bounds = nearbyLinks[i].getBoundingClientRect();
                if (bounds.top >= overlapBottom) break;
                linksRight = Math.max(linksRight, bounds.right + inset);
            }

            const leftLimit = Math.min(linksRight, rightLimit - 192);
            const space = rightLimit - leftLimit;
            let width = Math.min(288, space);
            panel.style.width = `${width}px`;
            if (panel.offsetHeight > availableHeight) {
                width = space;
                panel.style.width = `${width}px`;
            }
            if (panel.offsetHeight > availableHeight && descriptionNode) {
                // An unusually long description can exceed the viewport at paragraph size.
                // Keep the longest fitting excerpt, with the full record one link away.
                const words = fullDescription.split(/\s+/);
                let low = 0;
                let high = words.length;
                while (low < high) {
                    const middle = Math.ceil((low + high) / 2);
                    descriptionNode.data = `${words.slice(0, middle).join(' ')}…`;
                    if (panel.offsetHeight <= availableHeight) low = middle;
                    else high = middle - 1;
                }
                descriptionNode.data = low ? `${words.slice(0, low).join(' ')}…` : '';
            }
            panel.style.left = `${leftLimit + (space - width) / 2}px`;
            panel.style.top = `${preferredTop()}px`;
        }

        function select(link) {
            clearTimeout(leaveTimer);
            if (active === link) return;
            active = link;
            panel.hidden = true;
            if (!link) {
                panel.remove();
                hideImage();
                return;
            }

            nearbyLinks = Array.from(link.closest('p')?.querySelectorAll(selector) ?? [link]);
            title.textContent = label(link);
            link.after(panel);
            showDetails(null);
            showImage(link);
            showDetails(records.get(link.href));
        }

        const artworkLink = node => {
            const link = node?.closest?.(selector);
            return gallery.contains(link) ? link : null;
        };

        gallery.addEventListener('pointerover', event => {
            if (event.pointerType === 'mouse') mouseSeen = true;
        });

        gallery.addEventListener('mouseover', event => {
            if (!enabled()) return;
            const link = artworkLink(event.target);
            if (!link || link === hovered) return;
            hovered = link;
            clearTimeout(hoverTimer);
            clearTimeout(leaveTimer);
            hoverTimer = setTimeout(() => select(link), hoverDelay);
        });

        gallery.addEventListener('mouseout', event => {
            if (!enabled() || artworkLink(event.target) !== hovered || !hovered ||
                hovered.contains(event.relatedTarget)) return;
            hovered = null;
            clearTimeout(hoverTimer);
            if (panel.contains(event.relatedTarget)) return;
            if (active && details.querySelector('a') && !focused) {
                // Give the pointer time to cross the gap to the museum link.
                leaveTimer = setTimeout(() => select(focused), 350);
            } else {
                select(focused);
            }
        });

        panel.addEventListener('mouseenter', () => clearTimeout(leaveTimer));
        panel.addEventListener('mouseleave', () => select(hovered || focused));

        gallery.addEventListener('focusin', event => {
            if (!enabled() || panel.contains(event.target)) return;
            const link = artworkLink(event.target);
            if (!link) return;
            focused = link;
            clearTimeout(hoverTimer);
            select(link);
        });

        gallery.addEventListener('focusout', event => {
            if (!enabled() || panel.contains(event.relatedTarget)) return;
            if (event.target !== focused && !panel.contains(event.target)) return;
            focused = null;
            select(artworkLink(event.relatedTarget) || hovered);
        });

        new MutationObserver(() => {
            if (hovered && !gallery.contains(hovered)) {
                hovered = null;
                clearTimeout(hoverTimer);
            }
            if (focused && !gallery.contains(focused)) focused = null;
            if (active && !gallery.contains(active)) select(null);
        }).observe(gallery, { childList: true });

        function updateAvailability() {
            if (enabled()) return;
            hovered = focused = null;
            clearTimeout(hoverTimer);
            if (active) select(null);
        }

        roomForPanel.addEventListener('change', updateAvailability);
        desktopPointer.addEventListener('change', updateAvailability);
        img.addEventListener('load', position);
        window.addEventListener('resize', position);
        window.addEventListener('scroll', position, { passive: true });

        return { enabled, position };
    };
})();

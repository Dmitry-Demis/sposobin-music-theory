/* ============================================
   NAVIGATION: Sidebar, TOC, ScrollSpy, Progress
   Sposobin Music Theory - Navigation Controller
   ============================================ */

(function () {
    'use strict';

    // ── Constants ──────────────────────────────────────────────
    var MOBILE_BREAKPOINT = 1024;
    var SCROLL_THROTTLE_MS = 16;        // ~60 fps
    var SCROLL_SPY_OFFSET = 120;        // px from top to trigger section
    var TOC_CONTAINER_ID = 'auto-toc';
    var PROGRESS_BAR_ID = 'reading-progress';

    // ── State ──────────────────────────────────────────────────
    var sidebar = null;
    var menuBtn = null;
    var overlay = null;
    var progressBar = null;
    var tocContainer = null;
    var sectionHeadings = [];
    var tocLinks = [];
    var ticking = false;

    // ============================================================
    //  1. MOBILE SIDEBAR TOGGLE
    // ============================================================

    function initMobileSidebar() {
        sidebar = document.querySelector('.sidebar');
        menuBtn = document.querySelector('.mobile-menu-btn');

        if (!sidebar || !menuBtn) return;

        // Create overlay for closing sidebar when tapping outside
        overlay = document.createElement('div');
        overlay.className = 'sidebar-overlay';
        overlay.setAttribute('aria-hidden', 'true');
        injectOverlayStyles();
        document.body.appendChild(overlay);

        menuBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            toggleSidebar();
        });

        overlay.addEventListener('click', function () {
            closeSidebar();
        });

        // Close on Escape key
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && sidebar.classList.contains('open')) {
                closeSidebar();
                menuBtn.focus();
            }
        });

        // Close sidebar when a nav link is clicked (mobile UX)
        var navLinks = sidebar.querySelectorAll('.sidebar-nav a');
        for (var i = 0; i < navLinks.length; i++) {
            navLinks[i].addEventListener('click', function () {
                if (window.innerWidth <= MOBILE_BREAKPOINT) {
                    closeSidebar();
                }
            });
        }
    }

    function toggleSidebar() {
        if (!sidebar) return;
        var isOpen = sidebar.classList.toggle('open');
        overlay.classList.toggle('visible', isOpen);
        menuBtn.setAttribute('aria-expanded', String(isOpen));
        document.body.style.overflow = isOpen ? 'hidden' : '';
    }

    function closeSidebar() {
        if (!sidebar) return;
        sidebar.classList.remove('open');
        overlay.classList.remove('visible');
        menuBtn.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
    }

    function injectOverlayStyles() {
        if (document.getElementById('nav-overlay-styles')) return;
        var style = document.createElement('style');
        style.id = 'nav-overlay-styles';
        style.textContent =
            '.sidebar-overlay{' +
                'position:fixed;inset:0;' +
                'background:rgba(0,0,0,0.5);' +
                'z-index:' + 0 + ';' +   // just below sidebar (sidebar is z-index: 1)
                'opacity:0;pointer-events:none;' +
                'transition:opacity 250ms ease;' +
            '}' +
            '.sidebar-overlay.visible{' +
                'opacity:1;pointer-events:auto;' +
            '}' +
            '@media(min-width:' + (MOBILE_BREAKPOINT + 1) + 'px){' +
                '.sidebar-overlay{display:none;}' +
            '}';
        document.head.appendChild(style);
    }

    // Close sidebar if window resizes past breakpoint
    window.addEventListener('resize', debounce(function () {
        if (window.innerWidth > MOBILE_BREAKPOINT) {
            closeSidebar();
        }
    }, 150));

    // ============================================================
    //  2. ACTIVE NAV ITEM HIGHLIGHTING (on page load)
    // ============================================================

    function highlightActiveNavItem() {
        var navLinks = document.querySelectorAll('.sidebar-nav a');
        if (!navLinks.length) return;

        var currentPage = getCurrentPageName();
        if (!currentPage) return;

        for (var i = 0; i < navLinks.length; i++) {
            var link = navLinks[i];
            var href = link.getAttribute('href');
            if (!href) continue;

            // Extract just the filename from href (handle relative paths)
            var linkPage = href.split('/').pop().split('?')[0].split('#')[0];

            if (linkPage === currentPage) {
                link.classList.add('active');
                // Ensure active link is visible within scrollable sidebar
                scrollIntoViewIfNeeded(link, sidebar);
            } else {
                link.classList.remove('active');
            }
        }
    }

    function getCurrentPageName() {
        var path = window.location.pathname;
        var page = path.split('/').pop();
        // Default to index.html if path ends with /
        return page || 'index.html';
    }

    function scrollIntoViewIfNeeded(el, container) {
        if (!el || !container) return;
        var elRect = el.getBoundingClientRect();
        var containerRect = container.getBoundingClientRect();
        if (elRect.top < containerRect.top || elRect.bottom > containerRect.bottom) {
            el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
    }

    // ============================================================
    //  3. SMOOTH SCROLL FOR ANCHOR LINKS
    // ============================================================

    function initSmoothScroll() {
        document.addEventListener('click', function (e) {
            var link = e.target.closest('a[href^="#"]');
            if (!link) return;

            var targetId = link.getAttribute('href');
            if (!targetId || targetId === '#') return;

            var target = document.querySelector(targetId);
            if (!target) return;

            e.preventDefault();

            var headerHeight = getHeaderHeight();
            var targetTop = target.getBoundingClientRect().top + window.pageYOffset - headerHeight - 16;

            window.scrollTo({
                top: Math.max(0, targetTop),
                behavior: 'smooth'
            });

            // Update URL hash without jumping
            if (history.pushState) {
                history.pushState(null, '', targetId);
            }
        });
    }

    function getHeaderHeight() {
        var header = document.querySelector('.site-header');
        return header ? header.offsetHeight : 0;
    }

    // ============================================================
    //  4. AUTO-GENERATE TABLE OF CONTENTS
    // ============================================================

    function initTableOfContents() {
        var chapterContent = document.querySelector('.chapter-content');
        if (!chapterContent) return;

        // Detect if this is a landing page (no .chapter-content means landing)
        // Extra check: skip if explicitly marked as landing
        if (document.body.classList.contains('landing-page')) return;

        var headings = chapterContent.querySelectorAll('h2, h3');
        if (headings.length < 2) return; // Not enough headings to warrant a TOC

        // Ensure all headings have IDs for anchor linking
        assignHeadingIds(headings);

        // Build the TOC DOM
        tocContainer = createTocElement(headings);
        document.body.appendChild(tocContainer);

        // Collect TOC links for scroll spy
        tocLinks = tocContainer.querySelectorAll('.toc-link');

        // Inject TOC-specific styles
        injectTocStyles();

        // Show/hide based on viewport width
        updateTocVisibility();
        window.addEventListener('resize', debounce(updateTocVisibility, 150));
    }

    function assignHeadingIds(headings) {
        var usedIds = {};
        for (var i = 0; i < headings.length; i++) {
            var heading = headings[i];
            if (!heading.id) {
                var base = transliterate(heading.textContent.trim())
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-+|-+$/g, '');
                var id = base || 'section-' + i;
                // Deduplicate
                if (usedIds[id]) {
                    usedIds[id]++;
                    id = id + '-' + usedIds[id];
                } else {
                    usedIds[id] = 1;
                }
                heading.id = id;
            }
        }
    }

    /**
     * Basic Cyrillic-to-Latin transliteration for generating URL-friendly IDs.
     */
    function transliterate(text) {
        var map = {
            'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'yo',
            'ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m',
            'н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u',
            'ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch',
            'ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya',
            ' ':'-'
        };
        var result = '';
        for (var i = 0; i < text.length; i++) {
            var ch = text[i];
            var lower = ch.toLowerCase();
            if (map[lower] !== undefined) {
                result += map[lower];
            } else {
                result += ch;
            }
        }
        return result;
    }

    function createTocElement(headings) {
        var toc = document.createElement('nav');
        toc.id = TOC_CONTAINER_ID;
        toc.className = 'auto-toc';
        toc.setAttribute('aria-label', 'Содержание страницы');

        var title = document.createElement('div');
        title.className = 'toc-title';
        title.textContent = 'Содержание';
        toc.appendChild(title);

        var list = document.createElement('ul');
        list.className = 'toc-list';

        for (var i = 0; i < headings.length; i++) {
            var heading = headings[i];
            var li = document.createElement('li');
            li.className = 'toc-item';
            if (heading.tagName === 'H3') {
                li.classList.add('toc-item--nested');
            }

            var a = document.createElement('a');
            a.className = 'toc-link';
            a.href = '#' + heading.id;
            a.textContent = heading.textContent.trim();
            a.setAttribute('data-target', heading.id);

            li.appendChild(a);
            list.appendChild(li);
        }

        toc.appendChild(list);
        return toc;
    }

    function updateTocVisibility() {
        if (!tocContainer) return;
        // Only show on desktop when sidebar is visible (> breakpoint)
        // and when content area is wide enough for the TOC not to overlap
        var show = window.innerWidth > MOBILE_BREAKPOINT + 300;
        tocContainer.style.display = show ? '' : 'none';
    }

    function injectTocStyles() {
        if (document.getElementById('nav-toc-styles')) return;
        var style = document.createElement('style');
        style.id = 'nav-toc-styles';
        style.textContent =
            '.auto-toc{' +
                'position:fixed;' +
                'top:calc(var(--header-height, 64px) + 2rem);' +
                'right:2rem;' +
                'width:220px;' +
                'max-height:calc(100vh - var(--header-height, 64px) - 4rem);' +
                'overflow-y:auto;' +
                'padding:1rem 0;' +
                'z-index:100;' +
            '}' +
            '.toc-title{' +
                'font-size:0.75rem;' +
                'font-weight:600;' +
                'text-transform:uppercase;' +
                'letter-spacing:0.1em;' +
                'color:var(--text-tertiary, #6e7681);' +
                'padding:0 0.75rem 0.5rem;' +
            '}' +
            '.toc-list{' +
                'list-style:none;' +
                'padding:0;margin:0;' +
            '}' +
            '.toc-item{' +
                'margin:0;' +
            '}' +
            '.toc-item--nested{' +
                'padding-left:0.75rem;' +
            '}' +
            '.toc-link{' +
                'display:block;' +
                'padding:0.3rem 0.75rem;' +
                'font-size:0.8125rem;' +
                'color:var(--text-secondary, #8b949e);' +
                'text-decoration:none;' +
                'border-left:2px solid transparent;' +
                'transition:all 150ms ease;' +
                'line-height:1.4;' +
                'white-space:nowrap;' +
                'overflow:hidden;' +
                'text-overflow:ellipsis;' +
            '}' +
            '.toc-link:hover{' +
                'color:var(--text-primary, #e6edf3);' +
                'border-left-color:var(--border-secondary, #484f58);' +
                'text-decoration:none;' +
            '}' +
            '.toc-link.active{' +
                'color:var(--accent-blue, #58a6ff);' +
                'border-left-color:var(--accent-blue, #58a6ff);' +
                'font-weight:500;' +
            '}' +
            '.toc-item--nested .toc-link{' +
                'font-size:0.75rem;' +
            '}' +
            /* Scrollbar for long TOCs */
            '.auto-toc::-webkit-scrollbar{width:3px;}' +
            '.auto-toc::-webkit-scrollbar-track{background:transparent;}' +
            '.auto-toc::-webkit-scrollbar-thumb{' +
                'background:var(--border-primary, #30363d);' +
                'border-radius:9999px;' +
            '}';
        document.head.appendChild(style);
    }

    // ============================================================
    //  5. READING PROGRESS BAR
    // ============================================================

    function initProgressBar() {
        // Only on lesson pages (pages with .chapter-content)
        var chapterContent = document.querySelector('.chapter-content');
        if (!chapterContent) return;

        progressBar = document.createElement('div');
        progressBar.id = PROGRESS_BAR_ID;
        progressBar.className = 'reading-progress';
        progressBar.setAttribute('role', 'progressbar');
        progressBar.setAttribute('aria-valuemin', '0');
        progressBar.setAttribute('aria-valuemax', '100');
        progressBar.setAttribute('aria-valuenow', '0');
        progressBar.setAttribute('aria-label', 'Прогресс чтения');

        var fill = document.createElement('div');
        fill.className = 'reading-progress-fill';
        progressBar.appendChild(fill);

        document.body.appendChild(progressBar);

        injectProgressBarStyles();
    }

    function updateProgressBar() {
        if (!progressBar) return;

        var scrollTop = window.pageYOffset || document.documentElement.scrollTop;
        var docHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
        var progress = docHeight > 0 ? Math.min((scrollTop / docHeight) * 100, 100) : 0;

        var fill = progressBar.querySelector('.reading-progress-fill');
        if (fill) {
            fill.style.width = progress + '%';
        }
        progressBar.setAttribute('aria-valuenow', String(Math.round(progress)));
    }

    function injectProgressBarStyles() {
        if (document.getElementById('nav-progress-styles')) return;
        var style = document.createElement('style');
        style.id = 'nav-progress-styles';
        style.textContent =
            '.reading-progress{' +
                'position:fixed;' +
                'top:0;left:0;right:0;' +
                'height:3px;' +
                'z-index:' + 1000 + ';' +
                'background:transparent;' +
                'pointer-events:none;' +
            '}' +
            '.reading-progress-fill{' +
                'height:100%;width:0%;' +
                'background:linear-gradient(90deg, var(--accent-blue, #58a6ff), var(--accent-purple, #bc8cff));' +
                'transition:width 100ms linear;' +
                'border-radius:0 2px 2px 0;' +
            '}';
        document.head.appendChild(style);
    }

    // ============================================================
    //  6. SCROLL SPY
    // ============================================================

    function initScrollSpy() {
        var chapterContent = document.querySelector('.chapter-content');
        if (!chapterContent) return;

        sectionHeadings = chapterContent.querySelectorAll('h2, h3');
        if (!sectionHeadings.length) return;
    }

    function onScroll() {
        if (ticking) return;
        ticking = true;

        requestAnimationFrame(function () {
            updateProgressBar();
            updateScrollSpy();
            ticking = false;
        });
    }

    function updateScrollSpy() {
        if (!sectionHeadings || !sectionHeadings.length) return;

        var scrollTop = window.pageYOffset || document.documentElement.scrollTop;
        var activeId = null;

        // Walk headings top-to-bottom. The last heading whose top is above
        // the spy offset line is the "active" one.
        for (var i = 0; i < sectionHeadings.length; i++) {
            var heading = sectionHeadings[i];
            var rect = heading.getBoundingClientRect();
            if (rect.top <= SCROLL_SPY_OFFSET) {
                activeId = heading.id;
            } else {
                break;
            }
        }

        // If we haven't scrolled past the first heading, nothing is active
        // unless we're near the top.
        if (!activeId && sectionHeadings.length > 0) {
            var firstRect = sectionHeadings[0].getBoundingClientRect();
            if (firstRect.top <= SCROLL_SPY_OFFSET + 200) {
                activeId = sectionHeadings[0].id;
            }
        }

        // Update TOC links
        updateTocActive(activeId);

        // Update sidebar links (for anchor-based navigation within a page)
        updateSidebarScrollSpy(activeId);
    }

    function updateTocActive(activeId) {
        if (!tocLinks || !tocLinks.length) return;

        for (var i = 0; i < tocLinks.length; i++) {
            var link = tocLinks[i];
            if (link.getAttribute('data-target') === activeId) {
                link.classList.add('active');
            } else {
                link.classList.remove('active');
            }
        }
    }

    function updateSidebarScrollSpy(activeId) {
        // Only update sidebar links that are anchor links pointing to
        // sections within the same page (href="#something").
        var sidebarAnchors = document.querySelectorAll('.sidebar-nav a[href^="#"]');
        if (!sidebarAnchors.length) return;

        for (var i = 0; i < sidebarAnchors.length; i++) {
            var link = sidebarAnchors[i];
            var targetId = link.getAttribute('href').substring(1);
            if (targetId === activeId) {
                link.classList.add('active');
            } else {
                link.classList.remove('active');
            }
        }
    }

    // ============================================================
    //  UTILITIES
    // ============================================================

    function debounce(fn, delay) {
        var timer = null;
        return function () {
            var context = this;
            var args = arguments;
            clearTimeout(timer);
            timer = setTimeout(function () {
                fn.apply(context, args);
            }, delay);
        };
    }

    // ============================================================
    //  INITIALIZATION
    // ============================================================

    function init() {
        initMobileSidebar();
        highlightActiveNavItem();
        initSmoothScroll();
        initTableOfContents();
        initProgressBar();
        initScrollSpy();

        // Attach unified scroll handler (throttled via rAF)
        window.addEventListener('scroll', onScroll, { passive: true });

        // Initial update
        updateProgressBar();
        updateScrollSpy();
    }

    // Run on DOMContentLoaded
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        // DOM is already ready (script loaded with defer or at end of body)
        init();
    }

})();

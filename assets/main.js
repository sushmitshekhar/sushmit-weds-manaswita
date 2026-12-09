(() => {
  "use strict";

  const WEDDING_TARGET_ISO = "2027-02-16T19:30:00+05:30";
  const WEDDING_END_ISO = "2027-02-17T02:00:00+05:30";

  /**
   * Lightweight visitor & interaction telemetry sent to /api/track (Vercel Serverless Logger).
   */
  const TRACKING_SESSION_ID = (() => {
    try {
      const existing = sessionStorage.getItem("invite_session_id");
      if (existing) return existing;
      const created =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem("invite_session_id", created);
      return created;
    } catch {
      return `s_${Date.now().toString(36)}`;
    }
  })();

  function getInviteUrlMeta() {
    const params = new URLSearchParams(window.location.search);
    const guestTag = (
      params.get("guest") ||
      params.get("to") ||
      params.get("invite") ||
      ""
    ).trim();
    const via = (
      params.get("via") ||
      params.get("utm_source") ||
      params.get("from") ||
      ""
    ).trim();
    return { guestTag, via };
  }

  function trackVisitorEvent(eventType, details) {
    if (window.location.protocol === "file:") return;
    try {
      const { guestTag, via } = getInviteUrlMeta();
      const tz =
        typeof Intl !== "undefined"
          ? Intl.DateTimeFormat().resolvedOptions().timeZone || ""
          : "";
      const conn =
        navigator.connection && navigator.connection.effectiveType
          ? navigator.connection.effectiveType
          : "";

      const payload = JSON.stringify({
        eventType,
        sessionId: TRACKING_SESSION_ID,
        guestTag,
        via,
        referrer: document.referrer || "",
        pageUrl: window.location.href,
        screen: `${window.screen?.width || 0}x${window.screen?.height || 0}`,
        viewport: `${window.innerWidth || 0}x${window.innerHeight || 0}`,
        language: navigator.language || "",
        timezone: tz,
        connection: conn,
        details: details || undefined,
      });

      if (navigator.sendBeacon) {
        const blob = new Blob([payload], { type: "application/json" });
        if (navigator.sendBeacon("/api/track", blob)) return;
      }

      fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Never disrupt guest experience
    }
  }

  function initVisitorTracking() {
    trackVisitorEvent("page_view");

    // Pre-fill RSVP name if guest opened a personalized ?guest= link
    const { guestTag } = getInviteUrlMeta();
    const nameInput = document.getElementById("guest-name");
    if (guestTag && nameInput && !nameInput.value) {
      nameInput.value = guestTag;
    }

    // Track Google Maps direction clicks
    document.querySelectorAll('a[href*="google.com/maps"]').forEach((link) => {
      link.addEventListener("click", () => {
        trackVisitorEvent("map_click", {
          label: link.textContent?.trim() || "Google Maps",
          href: link.href,
        });
      });
    });

    // Track first view of major sections
    if ("IntersectionObserver" in window) {
      const seenSections = new Set();
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting && entry.target.id && !seenSections.has(entry.target.id)) {
              seenSections.add(entry.target.id);
              trackVisitorEvent("section_view", { section: entry.target.id });
            }
          }
        },
        { threshold: 0.35 }
      );
      ["invitation", "families", "events", "countdown-section", "travel", "rsvp"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) observer.observe(el);
      });
    }
  }

  /**
   * Live vanilla JavaScript countdown timer to February 16, 2027 (IST).
   */
  function initCountdown() {
    const daysEl = document.getElementById("cd-days");
    const hoursEl = document.getElementById("cd-hours");
    const minutesEl = document.getElementById("cd-minutes");
    const secondsEl = document.getElementById("cd-seconds");
    const statusEl = document.getElementById("countdown-status");

    if (!daysEl || !hoursEl || !minutesEl || !secondsEl) return;

    const targetTime = Date.parse(WEDDING_TARGET_ISO);
    const endTime = Date.parse(WEDDING_END_ISO);
    const lastRendered = { days: "", hours: "", minutes: "", seconds: "" };

    function setUnit(el, key, value) {
      if (lastRendered[key] !== value) {
        el.textContent = value;
        lastRendered[key] = value;
      }
    }

    function tick() {
      const now = Date.now();
      const diff = targetTime - now;

      if (diff <= 0) {
        setUnit(daysEl, "days", "00");
        setUnit(hoursEl, "hours", "00");
        setUnit(minutesEl, "minutes", "00");
        setUnit(secondsEl, "seconds", "00");

        if (statusEl) {
          statusEl.textContent =
            now <= endTime
              ? "Today is the Wedding Day — Let the celebrations begin!"
              : "Happily Celebrating — Thank you for sharing in our joy!";
          statusEl.classList.remove("hidden");
        }
        return false;
      }

      const totalSeconds = Math.floor(diff / 1000);
      const days = Math.floor(totalSeconds / 86400);
      const hours = Math.floor((totalSeconds % 86400) / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;

      setUnit(daysEl, "days", String(days).padStart(2, "0"));
      setUnit(hoursEl, "hours", String(hours).padStart(2, "0"));
      setUnit(minutesEl, "minutes", String(minutes).padStart(2, "0"));
      setUnit(secondsEl, "seconds", String(seconds).padStart(2, "0"));
      return true;
    }

    const shouldContinue = tick();
    if (!shouldContinue) return;

    const timerId = window.setInterval(() => {
      if (!tick()) {
        window.clearInterval(timerId);
      }
    }, 1000);

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        tick();
      }
    });
  }

  /**
   * Initializes the ScrollVite "Zari" Envelope & Wax Seal Interaction:
   * - Tapping wax seal, envelope, overlay, or "Tap to Open" button unseals the envelope
   * - Gold wax seal dissolves, 3D flap swings open, and royal stationery card glides upward
   * - Smoothly auto-scrolls down into the formal invitation after card reaches peak reveal
   * - Supports auto-open on scroll, instant skip, and replay from footer
   */
  function initEnvelope() {
    const stage = document.getElementById("envelope-intro");
    const envelope = document.getElementById("royal-envelope");
    const seal = document.getElementById("wax-seal");
    const tapOverlay = document.getElementById("env-tap-overlay");
    const tapBtn = document.getElementById("tap-open-btn");
    const tapBtnText = document.getElementById("tap-open-btn-text");
    const subHint = document.getElementById("env-sub-hint");
    const letter = document.getElementById("env-letter");
    const skipBtn = document.getElementById("skip-envelope-btn");
    const replayBtn = document.getElementById("replay-opening-btn");
    const invitationEl = document.getElementById("invitation");

    if (!stage || !envelope) return;

    let isOpen = false;
    let autoScrollTimer = null;

    function openEnvelope(scrollImmediately = false) {
      if (isOpen) {
        if (invitationEl) {
          invitationEl.scrollIntoView({ behavior: "smooth" });
        }
        return;
      }

      isOpen = true;
      stage.classList.add("is-open");
      trackVisitorEvent("envelope_opened");

      if (tapBtnText) {
        tapBtnText.textContent = "Invitation Unsealed";
      }
      if (subHint) {
        subHint.textContent = "Scroll down or tap card to view full invitation ↓";
      }

      if (scrollImmediately) {
        if (invitationEl) {
          invitationEl.scrollIntoView({ behavior: "smooth" });
        }
      } else {
        // Allow the flap (850ms) and rising card (1100ms) to complete smoothly before gliding down
        if (autoScrollTimer) clearTimeout(autoScrollTimer);
        autoScrollTimer = window.setTimeout(() => {
          // Only auto-scroll if user hasn't already scrolled manually past the stage
          if (window.scrollY < 200 && invitationEl) {
            invitationEl.scrollIntoView({ behavior: "smooth" });
          }
        }, 1300);
      }
    }

    // Click on entire envelope or overlay
    envelope.addEventListener("click", () => openEnvelope(false));
    envelope.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openEnvelope(false);
      }
    });

    if (tapOverlay) {
      tapOverlay.addEventListener("click", (e) => {
        e.stopPropagation();
        openEnvelope(false);
      });
    }

    // Click directly on the wax seal
    if (seal) {
      seal.addEventListener("click", (e) => {
        e.stopPropagation();
        openEnvelope(false);
      });
    }

    // Click on the "Tap to Open Invitation" pill button
    if (tapBtn) {
      tapBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openEnvelope(false);
      });
    }

    // Click on the rising stationery card
    if (letter) {
      letter.addEventListener("click", (e) => {
        e.stopPropagation();
        if (invitationEl) {
          invitationEl.scrollIntoView({ behavior: "smooth" });
        }
      });
    }

    // Quick skip button
    if (skipBtn) {
      skipBtn.addEventListener("click", (e) => {
        e.preventDefault();
        openEnvelope(true);
      });
    }

    // Auto-open on scroll: if user starts scrolling down without tapping, smoothly unseal
    let hasScrolledPast = false;
    window.addEventListener("scroll", () => {
      if (!hasScrolledPast && !isOpen && window.scrollY > 40) {
        hasScrolledPast = true;
        openEnvelope(false);
      }
    }, { passive: true });

    // Replay opening from footer
    if (replayBtn) {
      replayBtn.addEventListener("click", (e) => {
        e.preventDefault();
        if (autoScrollTimer) clearTimeout(autoScrollTimer);
        isOpen = false;
        hasScrolledPast = false;
        stage.classList.remove("is-open");
        if (tapBtnText) {
          tapBtnText.textContent = "Tap to Open Invitation";
        }
        if (subHint) {
          subHint.textContent = "Or scroll down to explore";
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  }

  /**
   * Initializes Sticky Navigation and Scroll Progress:
   * - Active link highlighting
   * - Smooth scrolling to sections
   * - Scroll progress bar
   */
  function initScrollStory() {
    const navLinks = Array.from(document.querySelectorAll(".nav-link[href^='#']"));
    const chapters = [
      "envelope-intro",
      "invitation",
      "families",
      "events",
      "travel",
      "rsvp",
    ].map((id) => document.getElementById(id)).filter(Boolean);

    // Smooth click handler for navigation links
    const allScrollLinks = Array.from(document.querySelectorAll("a[href^='#']"));

    for (const link of allScrollLinks) {
      link.addEventListener("click", (e) => {
        const href = link.getAttribute("href");
        if (!href || href === "#") return;
        const targetId = href.slice(1);
        const targetEl = document.getElementById(targetId);
        if (targetEl) {
          e.preventDefault();
          targetEl.scrollIntoView({ behavior: "smooth" });
          window.history.pushState(null, "", `#${targetId}`);
        }
      });
    }

    const progressBar = document.querySelector(".scroll-progress-bar");
    const supportsCssScrollTimeline =
      typeof CSS !== "undefined" && CSS.supports("animation-timeline: scroll()");

    function setActiveChapter(activeId) {
      for (const link of navLinks) {
        const isMatch = link.getAttribute("href") === `#${activeId}`;
        if (isMatch) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      }
    }

    if (typeof IntersectionObserver !== "undefined" && chapters.length) {
      const chapterObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              setActiveChapter(entry.target.id);
            }
          }
        },
        {
          rootMargin: "-25% 0px -45% 0px",
          threshold: 0,
        }
      );

      for (const chap of chapters) {
        chapterObserver.observe(chap);
      }
    }

    // Scroll update loop for fallback progress bar
    let ticking = false;

    function onScrollUpdate() {
      const scrollY = window.scrollY || window.pageYOffset;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;

      if (!supportsCssScrollTimeline && progressBar && docHeight > 0) {
        const progress = Math.min(1, Math.max(0, scrollY / docHeight));
        progressBar.style.transform = `scaleX(${progress})`;
      }

      ticking = false;
    }

    window.addEventListener(
      "scroll",
      () => {
        if (!ticking) {
          window.requestAnimationFrame(onScrollUpdate);
          ticking = true;
        }
      },
      { passive: true }
    );

    onScrollUpdate();
  }

  /**
   * Progressive IntersectionObserver reveal fallback when native CSS scroll-driven
   * view timelines are unavailable (e.g., Firefox) and user allows motion.
   */
  function initScrollReveals() {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;

    const supportsNativeViewTimeline =
      typeof CSS !== "undefined" &&
      CSS.supports("(animation-timeline: view()) and (animation-range: entry)");

    if (supportsNativeViewTimeline || typeof IntersectionObserver === "undefined") return;

    const configs = [
      { selector: ".reveal-on-scroll", fallbackClass: "reveal-fallback" },
      { selector: ".reveal-from-left", fallbackClass: "reveal-fallback-left" },
      { selector: ".reveal-from-right", fallbackClass: "reveal-fallback-right" },
      { selector: ".reveal-scale", fallbackClass: "reveal-fallback-scale" },
    ];

    const observer = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            obs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 }
    );

    for (const { selector, fallbackClass } of configs) {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        el.classList.add(fallbackClass);
        observer.observe(el);
      }
    }
  }

  /**
   * Generates and downloads a valid .ics calendar invite for February 16, 2027.
   */
  function downloadWeddingCalendar(guestName) {
    const summary = "Sushmit & Manaswita's Wedding Celebrations";
    const location = "Beldhi Golf Course, Northern Town, Bistupur, Jamshedpur, Jharkhand 831001";
    const description =
      `Wedding Celebrations of Sushmit & Manaswita (15–16 February 2027).\n` +
      `• Feb 15: Sangeet & Ring Ceremony (7:00 PM onwards, Akino (Luxury Stay) Boutique Hotel, Bistupur)\n` +
      `• Feb 16: Haldi (10:00 AM onwards, F Road, Sonari West)\n` +
      `• Feb 16: The Wedding Ceremony & Reception (7:00 PM onwards, 8:00 PM Baraat at Beldhi Golf Course, Jamshedpur)\n` +
      `With warm blessings from Chandra Shekhar Prasad, Indira Dutta, Bhaskar Datta, Rama Sutradhar Datta & Families.` +
      (guestName ? ` Reserved for ${guestName}.` : "");

    const icsLines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Sushmit & Manaswita Wedding//Invitation//EN",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      "UID:sushmit-manaswita-20270216@beldhigolfcourse",
      "DTSTAMP:20261110T073000Z",
      "DTSTART:20270216T140000Z",
      "DTEND:20270216T193000Z",
      `SUMMARY:${summary}`,
      `LOCATION:${location}`,
      `DESCRIPTION:${description}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ];

    const blob = new Blob([icsLines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sushmit-manaswita-wedding.ics";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /**
   * Remote RSVP Backend Configuration.
   * Connect your RSVP form to Google Forms (or Google Sheets Apps Script).
   *
   * OPTION 1: Google Form (Recommended — no coding required, auto-syncs to Google Sheets)
   * 1. Create a Google Form with fields:
   *    - Guest Full Name (Short answer)
   *    - Number of Attendees (Short answer or Dropdown 1-10)
   *    - Events Attending (Checkboxes: Sangeet & Ring Ceremony, Haldi, Wedding & Reception)
   *    - Ready to Dance? (Multiple choice: "Yes! Save us a spot on the Sangeet dance floor", "Cheering warmly from the sidelines")
   *    - Warm Wishes / Note (Paragraph)
   * 2. Click the 3 dots (⋮) in the top-right of Google Forms -> "Get pre-filled link".
   * 3. Fill sample dummy answers into each field, click "Get link", and copy the link.
   * 4. Change "/viewform" at the end of the URL to "/formResponse", and paste it into endpointUrl below.
   * 5. Copy the "entry.123456789" parameters from the prefilled link into googleFormEntries below.
   * 6. Set enabled: true.
   *
   * OPTION 2: Google Apps Script Web App (Direct to Google Sheets via Webhook)
   * Paste your Apps Script Web App URL into endpointUrl and set isGoogleForm: false.
   */
  const RSVP_REMOTE_CONFIG = {
    // Connected to live Google Form & Sheet
    enabled: true,

    // Google Form formResponse endpoint:
    endpointUrl: "https://docs.google.com/forms/d/e/1FAIpQLScyzcyeE0xJjS_eLL8TdvoHqPNJzAEwBbxVuWM_P-3q0JU-Bg/formResponse",

    // Uses entry.* IDs and no-cors background post to avoid leaving the website
    isGoogleForm: true,

    // Verified Field IDs from published Google Form:
    googleFormEntries: {
      guestName: "entry.1008193965",
      guestPhone: "entry.1198403533",
      attendeesCount: "entry.190468016",
      events: "entry.1448873091",
      hotelAssistance: "entry.776531113",
      cabAssistance: "entry.1790014294",
      stationPickup: "", // Dedicated entry ID if added to Google Form (falls back to notes)
      readyToDance: "entry.1497753158",
      guestNote: "entry.771374680",
    },
  };

  /**
   * Initializes RSVP form controls, accessible validation, and confirmation view.
   */
  function initRsvpForm() {
    const form = document.getElementById("rsvp-form");
    const confirmation = document.getElementById("rsvp-confirmation");
    if (!form || !confirmation) return;

    const nameInput = document.getElementById("guest-name");
    const phoneInput = document.getElementById("guest-phone");
    const attendeesInput = document.getElementById("attendees-count");
    const decBtn = document.getElementById("dec-guests");
    const incBtn = document.getElementById("inc-guests");
    const suffixEl = document.getElementById("guests-label-suffix");
    const hotelCheckbox = document.getElementById("hotel-assistance");
    const cabCheckbox = document.getElementById("cab-assistance");
    const stationPickupCheckbox = document.getElementById("station-pickup");
    const danceToggle = document.getElementById("ready-to-dance");
    const danceStatusEl = document.getElementById("dance-status-text");
    const formAlert = document.getElementById("rsvp-form-alert");
    const confirmGreeting = document.getElementById("confirm-greeting");
    const confirmSummary = document.getElementById("confirm-summary");
    const downloadIcsBtn = document.getElementById("download-ics-btn");
    const editRsvpBtn = document.getElementById("edit-rsvp-btn");

    const supportsUserInvalid =
      typeof CSS !== "undefined" && CSS.supports("selector(:user-invalid)");
    const interactionState = new WeakMap();
    let lastSubmittedName = "";

    function updateGuestSuffix() {
      if (!attendeesInput) return;
      const min = Number.parseInt(attendeesInput.min || "1", 10);
      const max = Number.parseInt(attendeesInput.max || "10", 10);
      const count = Number.parseInt(attendeesInput.value, 10) || min;
      if (suffixEl) {
        suffixEl.textContent = count === 1 ? "Guest" : "Guests";
      }
      if (decBtn) decBtn.disabled = count <= min;
      if (incBtn) incBtn.disabled = count >= max;
    }

    function adjustAttendees(delta) {
      if (!attendeesInput) return;
      const min = Number.parseInt(attendeesInput.min || "1", 10);
      const max = Number.parseInt(attendeesInput.max || "10", 10);
      const current = Number.parseInt(attendeesInput.value, 10);
      const safeCurrent = Number.isNaN(current) ? 1 : current;
      const next = Math.min(max, Math.max(min, safeCurrent + delta));
      attendeesInput.value = String(next);
      attendeesInput.setCustomValidity("");
      syncFieldValidity(attendeesInput, true);
      updateGuestSuffix();
    }

    function validateTrimmedName() {
      if (!nameInput) return;
      if (nameInput.value.trim().length === 0) {
        nameInput.setCustomValidity("Please share your name so we can reserve your welcome.");
      } else {
        nameInput.setCustomValidity("");
      }
    }

    function validatePhone() {
      if (!phoneInput) return;
      const raw = phoneInput.value.trim();
      const digits = raw.replace(/\D/g, "");
      if (raw.length === 0) {
        phoneInput.setCustomValidity("Please enter your WhatsApp or phone number.");
      } else if (digits.length < 7 || digits.length > 15) {
        phoneInput.setCustomValidity("Please enter a valid phone number (7–15 digits).");
      } else {
        phoneInput.setCustomValidity("");
      }
    }

    function syncFieldValidity(input, forceShow = false) {
      if (!input || !input.checkValidity) return true;
      if (input === nameInput) validateTrimmedName();
      if (input === phoneInput) validatePhone();

      const valid = input.checkValidity();
      const state = interactionState.get(input) || { blurred: false };

      if (!valid && (forceShow || state.blurred)) {
        input.setAttribute("aria-invalid", "true");
        input.classList.add("user-invalid-fallback");
        input.classList.remove("user-valid-fallback");
      } else if (valid) {
        input.removeAttribute("aria-invalid");
        input.classList.remove("user-invalid-fallback");
        if (!supportsUserInvalid && state.blurred) {
          input.classList.add("user-valid-fallback");
        }
      }
      return valid;
    }

    if (decBtn) {
      decBtn.addEventListener("click", () => adjustAttendees(-1));
    }

    if (incBtn) {
      incBtn.addEventListener("click", () => adjustAttendees(1));
    }

    if (attendeesInput) {
      attendeesInput.addEventListener("input", () => {
        updateGuestSuffix();
        if (attendeesInput.hasAttribute("aria-invalid")) {
          syncFieldValidity(attendeesInput, true);
        }
      });
    }

    if (danceToggle && danceStatusEl) {
      const updateDanceText = () => {
        danceStatusEl.textContent = danceToggle.checked
          ? "Yes! Save us a spot on the Sangeet dance floor"
          : "Cheering warmly from the sidelines";
      };
      danceToggle.addEventListener("change", updateDanceText);
      updateDanceText();
    }

    const requiredInputs = [nameInput, phoneInput, attendeesInput].filter(Boolean);

    for (const input of requiredInputs) {
      input.addEventListener("blur", () => {
        interactionState.set(input, { blurred: true });
        syncFieldValidity(input, true);
      });

      input.addEventListener("input", () => {
        if (input === nameInput) validateTrimmedName();
        if (input === phoneInput) validatePhone();
        if (input.checkValidity()) {
          input.removeAttribute("aria-invalid");
          input.classList.remove("user-invalid-fallback");
          if (formAlert) formAlert.classList.add("hidden");
        }
      });
    }

    function renderSummaryRow(label, value) {
      const wrapper = document.createElement("div");
      wrapper.className = "rounded-lg bg-white/80 px-3 py-2 border border-cream-200";
      const dt = document.createElement("dt");
      dt.className = "text-[0.7rem] font-semibold uppercase tracking-wider text-gold-700";
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.className = "mt-0.5 font-medium text-emerald-900";
      dd.textContent = value;
      wrapper.append(dt, dd);
      return wrapper;
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      let firstInvalid = null;
      for (const input of requiredInputs) {
        interactionState.set(input, { blurred: true });
        const valid = syncFieldValidity(input, true);
        if (!valid && !firstInvalid) {
          firstInvalid = input;
        }
      }

      if (firstInvalid) {
        if (formAlert) {
          formAlert.textContent = "Please complete the highlighted required fields before submitting your RSVP.";
          formAlert.classList.remove("hidden");
        }
        firstInvalid.focus();
        return;
      }

      if (formAlert) formAlert.classList.add("hidden");

      const guestName = nameInput.value.trim();
      const guestPhone = phoneInput ? phoneInput.value.trim() : "";
      const attendeesCount = Number.parseInt(attendeesInput.value, 10) || 1;
      const arrivalDate = form.querySelector('input[name="arrival_date"]:checked')?.value || "";
      const selectedEvents = Array.from(form.querySelectorAll('input[name="events"]:checked')).map(
        (el) => el.value
      );
      const hotelRequested = Boolean(hotelCheckbox && hotelCheckbox.checked);
      const cabRequested = Boolean(cabCheckbox && cabCheckbox.checked);
      const stationPickupRequested = Boolean(stationPickupCheckbox && stationPickupCheckbox.checked);
      const readyToDance = Boolean(danceToggle && danceToggle.checked);
      const guestNote = document.getElementById("guest-note")?.value.trim() || "";

      lastSubmittedName = guestName;

      // Log full RSVP backup to /api/track alongside Google Forms
      trackVisitorEvent("rsvp_submitted", {
        guestName,
        guestPhone,
        attendeesCount,
        arrivalDate: arrivalDate || "Not specified",
        hotelRequested,
        cabRequested,
        stationPickupRequested,
        readyToDance,
        guestNote,
      });

      // Provide visual loading state on submit button
      const submitBtn = document.getElementById("rsvp-submit-btn");
      const originalBtnHtml = submitBtn ? submitBtn.innerHTML : "";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.setAttribute("aria-busy", "true");
        submitBtn.innerHTML = `
          <svg class="h-4 w-4 animate-spin text-gold-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10" stroke-opacity="0.25" stroke="currentColor"></circle>
            <path d="M12 2a10 10 0 0 1 10 10" stroke-linecap="round"></path>
          </svg>
          <span>Saving Your RSVP...</span>
        `;
      }

      // If remote backend (Google Forms or Google Apps Script) is enabled:
      if (RSVP_REMOTE_CONFIG.enabled && RSVP_REMOTE_CONFIG.endpointUrl) {
        try {
          if (RSVP_REMOTE_CONFIG.isGoogleForm) {
            const payload = new FormData();
            const entries = RSVP_REMOTE_CONFIG.googleFormEntries;
            if (entries.guestName) payload.append(entries.guestName, guestName);
            if (entries.guestPhone && guestPhone) payload.append(entries.guestPhone, guestPhone);
            if (entries.attendeesCount) payload.append(entries.attendeesCount, String(attendeesCount));
            if (entries.events && selectedEvents.length) {
              for (const ev of selectedEvents) {
                payload.append(entries.events, ev);
              }
            }
            if (entries.hotelAssistance) {
              payload.append(
                entries.hotelAssistance,
                hotelRequested
                  ? "Yes — please help coordinate hotel accommodation in Jamshedpur"
                  : "No — arrangements already made / not required"
              );
            }
            if (entries.cabAssistance) {
              payload.append(
                entries.cabAssistance,
                cabRequested
                  ? "Yes — need assistance / cab coordination from Ranchi to Jamshedpur"
                  : "No — travel arrangements already made"
              );
            }
            if (entries.stationPickup) {
              payload.append(
                entries.stationPickup,
                stationPickupRequested
                  ? "Yes — pickup assistance requested at Tatanagar Railway Station (TATA)"
                  : "No — station pickup not required"
              );
            }
            if (entries.readyToDance && danceToggle) {
              payload.append(
                entries.readyToDance,
                readyToDance
                  ? "Yes! Save us a spot on the Sangeet dance floor"
                  : "Cheering warmly from the sidelines"
              );
            }

            // If arrival date or station pickup was selected/requested without a dedicated entry ID in Google Forms,
            // prepend note tags so hosts see them directly in their Google Sheet.
            const noteTags = [];
            if (arrivalDate) {
              noteTags.push(`[Arrival / Check-in: ${arrivalDate}]`);
            }
            if (stationPickupRequested && !entries.stationPickup) {
              noteTags.push(`[Tatanagar Railway Station Pickup Requested]`);
            }
            let finalNote = guestNote;
            if (noteTags.length > 0) {
              finalNote = finalNote ? `${noteTags.join("\n")}\n${finalNote}` : noteTags.join("\n");
            }

            if (entries.guestNote && finalNote) {
              payload.append(entries.guestNote, finalNote);
            }

            payload.append("fvv", "1");
            payload.append("pageHistory", "0");

            // Google Forms accepts background POST via no-cors mode without CORS blocks
            await fetch(RSVP_REMOTE_CONFIG.endpointUrl, {
              method: "POST",
              mode: "no-cors",
              body: payload,
            });
          } else {
            // Google Apps Script Web App or custom webhook
            await fetch(RSVP_REMOTE_CONFIG.endpointUrl, {
              method: "POST",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({
                guestName,
                guestPhone: guestPhone || "Not provided",
                attendeesCount: String(attendeesCount),
                arrivalDate: arrivalDate || "Not specified",
                events: selectedEvents.join(", "),
                hotelAssistance: hotelRequested ? "Requested" : "Not needed",
                cabAssistance: cabRequested ? "Requested" : "Not needed",
                stationPickup: stationPickupRequested ? "Requested (Tatanagar Junction)" : "Not needed",
                readyToDance: readyToDance ? "Yes" : "No",
                guestNote,
                submittedAt: new Date().toISOString(),
              }),
            });
          }
        } catch (err) {
          console.warn("Remote RSVP submission note:", err);
          // Always proceed so guest confirmation is never blocked by network anomalies
        }
      }

      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.removeAttribute("aria-busy");
        submitBtn.innerHTML = originalBtnHtml;
      }

      if (confirmGreeting) {
        confirmGreeting.textContent = `Thank You, ${guestName}!`;
      }

      if (confirmSummary) {
        const summaryRows = [
          renderSummaryRow("Guest / Family", guestName),
          renderSummaryRow("Party Size", `${attendeesCount} ${attendeesCount === 1 ? "Guest" : "Guests"}`),
        ];

        if (guestPhone) {
          summaryRows.push(renderSummaryRow("Phone / WhatsApp", guestPhone));
        }
        if (arrivalDate) {
          summaryRows.push(renderSummaryRow("Arrival / Check-in", arrivalDate));
        }

        summaryRows.push(
          renderSummaryRow(
            "Events Attending",
            selectedEvents.length ? selectedEvents.join(", ") : "Wedding Celebrations"
          ),
          renderSummaryRow(
            "Hotel Assistance",
            hotelRequested ? "Requested (Hospitality team will reach out)" : "Arrangements made / Not needed"
          ),
          renderSummaryRow(
            "Ranchi Cab Transfer",
            cabRequested ? "Requested (Coordination team will connect)" : "Not required"
          ),
          renderSummaryRow(
            "Station Pickup",
            stationPickupRequested ? "Requested (Tatanagar Junction / TATA)" : "Not required"
          ),
          renderSummaryRow(
            "Ready to Dance?",
            readyToDance ? "Yes — Bring on the Sangeet beats!" : "Cheering happily from the crowd"
          )
        );

        if (guestNote) {
          const noteNode = renderSummaryRow("Your Note", guestNote);
          noteNode.classList.add("sm:col-span-2");
          summaryRows.push(noteNode);
        }

        confirmSummary.replaceChildren(...summaryRows);
      }

      form.classList.add("hidden");
      confirmation.classList.remove("hidden");
      confirmation.focus();
    });

    if (editRsvpBtn) {
      editRsvpBtn.addEventListener("click", () => {
        confirmation.classList.add("hidden");
        form.classList.remove("hidden");
        nameInput?.focus();
      });
    }

    if (downloadIcsBtn) {
      downloadIcsBtn.addEventListener("click", () => {
        trackVisitorEvent("ics_download");
        downloadWeddingCalendar(lastSubmittedName);
      });
    }

    updateGuestSuffix();
  }

  document.addEventListener("DOMContentLoaded", () => {
    initVisitorTracking();
    initEnvelope();
    initScrollStory();
    initCountdown();
    initScrollReveals();
    initRsvpForm();
  });
})();


"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { appFont as inter } from "@/app/fonts";
import Icon from "@/components/ui/Icon";
// One login state for the whole site.
import { useAuth } from "@/components/layout/DockNav";
import { getDraft, listDrafts, onDraftsChange, draftFromServer, mergeDrafts } from "@/lib/bookingDrafts";
import { API, LIST_PATH, OPTIONS_PATH, PAGE, ICONS, PRICE_BUCKETS, SORTS, listOf, num, fee, splitList, patientApi, BOOKING_DRAFT } from "@/components/doctors/shared";
import { TherapistCard, CardSkeleton, ProfileModal } from "@/components/doctors/TherapistCards";
import { FilterPanel } from "@/components/doctors/Filters";
import BookingFlow from "@/components/doctors/BookingFlow";

/**
 * Public therapist directory (Inter), split into src/components/doctors/*:
 *    shared.js (API + helpers), TherapistCards.js, Filters.js, BookingSteps.js, BookingFlow.js, payment.js
 *  - List:    GET {API}/common?search=
 *  - Options: GET {API}/common/filter-options -> { specialties, languages, issues }
 *  - Detail:  GET {API}/patient/therapists/{id}   (fetched when "Book now" is clicked)
 *  - Booking: POST {API}/patient/booking/save     (saved step by step, same URL, body changes)
 *             GET  {API}/patient/booking/draft    (review step)
 *  - Layout:  filter sidebar on the left + results (3 per row).
 *  - Filters: multi-select checkboxes (OR inside a group, AND across groups), applied client-side.
 *  - Booking: requires patient login (mobile number + OTP popup), then the BookingFlow dialog
 *             (bottom of this file) opens and loads that therapist's details.
 */

/* ---------------------------------------------------------------------- */
/* Section                                                                */
/* ---------------------------------------------------------------------- */

// variant "preview" (home page): the same search, sort and filters, but only the first 6 matches
// and a "See all doctors" link.
// variant "full" (/doctors page): every doctor, with search, sort, filters and "Show more".
const PREVIEW_COUNT = 6;

export default function Doctors({ variant = "full", className = "mt-28" }) {
  const preview = variant === "preview";
  const { token, user, ready, isLoggedIn, loginOpen, openLogin, logout } = useAuth();

  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [specialties, setSpecialties] = useState([]);
  const [languages, setLanguages] = useState([]);
  const [issues, setIssues] = useState([]);
  const [prices, setPrices] = useState([]);
  const [sort, setSort] = useState("recommended");

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [visible, setVisible] = useState(PAGE);
  const [options, setOptions] = useState({ specialties: [], languages: [], issues: [] });
  const [profile, setProfile] = useState(null);
  const [booking, setBooking] = useState(null); // therapist currently being booked
  const [pending, setPending] = useState(null); // therapist waiting for the login to finish
  const [drawer, setDrawer] = useState(false);
  const [booked, setBooked] = useState({});

  // Book now (card) and Book a session (profile popup) both come here.
  // Logged in -> open the booking flow. Not logged in -> open the login popup and
  // remember the therapist; the effect below opens the flow right after OTP verify.
  const book = useCallback(
    (t) => {
      if (!ready) return; // still reading the saved login
      setProfile(null); // close the profile popup so the next popup is on top
      if (isLoggedIn) {
        setBooking(t);
      } else {
        setPending(t);
        openLogin();
      }
    },
    [ready, isLoggedIn, openLogin]
  );

  // login finished -> continue with the therapist the person picked
  useEffect(() => {
    if (pending && isLoggedIn) {
      setBooking(pending);
      setPending(null);
    }
  }, [pending, isLoggedIn]);

  // login popup closed without logging in -> forget the pending therapist
  useEffect(() => {
    if (pending && !loginOpen && !isLoggedIn) setPending(null);
  }, [pending, loginOpen, isLoggedIn]);

  const closeBooking = useCallback(() => setBooking(null), []);

  // Unfinished bookings (patient left before paying). Those doctors move to the front of the list
  // with a "Draft saved" tag and a "Continue appointment" button.
  //   browser drafts -> src/lib/bookingDrafts.js
  //   server draft   -> GET /patient/booking/draft (the patient's latest unpaid booking)
  const [localDrafts, setLocalDrafts] = useState([]);
  const [serverRow, setServerRow] = useState(null);
  const [draftTick, setDraftTick] = useState(0);
  useEffect(() => {
    if (!ready || !isLoggedIn) return;
    const sync = () => {
      setLocalDrafts(listDrafts(user));
      setDraftTick((n) => n + 1);
    };
    const t = setTimeout(sync, 0);
    const off = onDraftsChange(sync);
    return () => {
      clearTimeout(t);
      off();
    };
  }, [ready, isLoggedIn, user]);

  // ask the server again whenever the booking popup closes (it may have saved or paid)
  useEffect(() => {
    if (!ready || !isLoggedIn || booking) return;
    let off = false;
    patientApi(BOOKING_DRAFT, { token })
      .then((j) => !off && setServerRow(j?.data || null))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [ready, isLoggedIn, token, booking]);

  const drafts = useMemo(
    () => (isLoggedIn ? mergeDrafts(localDrafts, draftFromServer(serverRow)) : []),
    // draftTick: re-read after "Discard" hides a server draft
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isLoggedIn, localDrafts, serverRow, draftTick]
  );
  const draftBy = useMemo(() => new Map(drafts.map((d) => [String(d.therapist?.id), d])), [drafts]);

  // "Continue booking" from the Activities page links here as /doctors?book=<therapistId>
  useEffect(() => {
    if (!ready || loading) return;
    const id = new URLSearchParams(window.location.search).get("book");
    if (!id) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("book");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    const t = items.find((x) => String(x.id) === id) || getDraft(user, id)?.therapist || draftBy.get(id)?.therapist;
    if (t) setTimeout(() => book(t), 0);
  }, [ready, loading, items, user, book, draftBy]);

  // The server rejected the token: sign out, ask for login, and resume this therapist afterwards.
  const authExpired = useCallback(() => {
    setPending(booking);
    setBooking(null);
    logout();
    openLogin();
  }, [booking, logout, openLogin]);

  // debounce the search box
  useEffect(() => {
    const id = setTimeout(() => setSearch(query.trim()), 350);
    return () => clearTimeout(id);
  }, [query]);

  // filter options (once)
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`${API}${OPTIONS_PATH}`, { headers: { Accept: "application/json" }, signal: ctrl.signal })
      .then((r) => r.json())
      .then((j) => {
        const d = j?.data || {};
        setOptions({ specialties: listOf(d.specialties), languages: listOf(d.languages), issues: splitList(d.issues) });
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, []);

  // therapists (server handles text search; the rest is filtered client-side)
  useEffect(() => {
    const ctrl = new AbortController();
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    setLoading(true);
    setError("");
    fetch(`${API}${LIST_PATH}${qs}`, { headers: { Accept: "application/json" }, signal: ctrl.signal })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.status === false) throw new Error(j.message || `Request failed (${r.status})`);
        setItems(Array.isArray(j.data) ? j.data : []);
        setLoading(false);
      })
      .catch((e) => {
        if (e.name === "AbortError") return;
        setError(e.message || "Couldn't load therapists.");
        setLoading(false);
      });
    return () => ctrl.abort();
  }, [search, reload]);

  /* ---- filtering ---- */

  const matches = useCallback(
    (t, skip) => {
      if (skip !== "specialty" && specialties.length && !specialties.includes(t.specialty)) return false;
      if (skip !== "language" && languages.length && !listOf(t.languages).some((l) => languages.includes(l))) return false;
      if (skip !== "issue" && issues.length && !splitList(t.issues).some((i) => issues.includes(i))) return false;
      if (skip !== "price" && prices.length) {
        const n = num(t.session_fee);
        if (Number.isNaN(n)) return false;
        if (!PRICE_BUCKETS.some((b) => prices.includes(b.id) && b.test(n))) return false;
      }
      return true;
    },
    [specialties, languages, issues, prices]
  );

  const results = useMemo(() => {
    const out = items.filter((t) => matches(t));
    if (sort === "fee-asc") out.sort((a, b) => (num(a.session_fee) || 0) - (num(b.session_fee) || 0));
    else if (sort === "fee-desc") out.sort((a, b) => (num(b.session_fee) || 0) - (num(a.session_fee) || 0));
    else if (sort === "exp-desc") out.sort((a, b) => (num(b.therapy_hours) || 0) - (num(a.therapy_hours) || 0));
    // doctors with an unfinished booking always come first
    if (draftBy.size) out.sort((a, b) => Number(draftBy.has(String(b.id))) - Number(draftBy.has(String(a.id))));
    return out;
  }, [items, matches, sort, draftBy]);

  // reset pagination whenever the result set changes
  useEffect(() => setVisible(PAGE), [results.length, sort]);

  // option lists with live counts (merged with the filter-options endpoint)
  const groups = useMemo(() => {
    const build = (key, apiList, pick) => {
      const counts = new Map();
      apiList.forEach((v) => counts.set(v, 0));
      items.forEach((t) => {
        if (!matches(t, key)) return;
        pick(t).forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
      });
      // make sure values seen in data but not in the endpoint still appear
      items.forEach((t) => pick(t).forEach((v) => !counts.has(v) && counts.set(v, 0)));
      return [...counts.entries()].map(([value, count]) => ({ value, label: value, count }));
    };

    const toggle = (setter) => (v) => setter((arr) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]));

    const priceOptions = PRICE_BUCKETS.map((b) => ({
      value: b.id,
      label: b.label,
      count: items.filter((t) => {
        if (!matches(t, "price")) return false;
        const n = num(t.session_fee);
        return !Number.isNaN(n) && b.test(n);
      }).length,
    }));

    return [
      { key: "specialty", title: "Specialty", options: build("specialty", options.specialties, (t) => (t.specialty ? [t.specialty] : [])), selected: specialties, onToggle: toggle(setSpecialties), limit: 6 },
      { key: "language", title: "Language", options: build("language", options.languages, (t) => listOf(t.languages)), selected: languages, onToggle: toggle(setLanguages), limit: 6 },
      { key: "price", title: "Session fee", options: priceOptions, selected: prices, onToggle: toggle(setPrices), limit: 6 },
      { key: "issue", title: "Issues treated", options: build("issue", options.issues, (t) => splitList(t.issues)), selected: issues, onToggle: toggle(setIssues), limit: 6, defaultOpen: true },
    ];
  }, [items, options, matches, specialties, languages, issues, prices]);

  const activeCount = specialties.length + languages.length + issues.length + prices.length;

  // removable chips above the results
  const activeChips = [
    ...specialties.map((v) => ({ k: `s-${v}`, label: v, remove: () => setSpecialties((a) => a.filter((x) => x !== v)) })),
    ...languages.map((v) => ({ k: `l-${v}`, label: v, remove: () => setLanguages((a) => a.filter((x) => x !== v)) })),
    ...issues.map((v) => ({ k: `i-${v}`, label: v, remove: () => setIssues((a) => a.filter((x) => x !== v)) })),
    ...prices.map((v) => ({ k: `p-${v}`, label: PRICE_BUCKETS.find((b) => b.id === v)?.label || v, remove: () => setPrices((a) => a.filter((x) => x !== v)) })),
  ];

  const clearAll = useCallback(() => {
    setSpecialties([]);
    setLanguages([]);
    setIssues([]);
    setPrices([]);
    setQuery("");
    setSearch("");
  }, []);

  const closeProfile = useCallback(() => setProfile(null), []);

  // lock scroll while the mobile drawer is open
  useEffect(() => {
    if (!drawer) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drawer]);

  const panel = <FilterPanel groups={groups} activeCount={activeCount} onClear={clearAll} />;

  return (
    <section id="doctors" className={`${inter.className} relative mx-auto w-full max-w-7xl px-5 antialiased ${className}`}>
      {/* header */}
      <div className="mb-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-xl">
          <h2 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-[40px] sm:leading-[1.1]">Find a therapist who fits you.</h2>
          <p className="mt-3 text-base leading-relaxed text-slate-500">
            Meet verified professionals, hear how they speak, and book a session in the language you&apos;re most comfortable in.
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
          {[
            [ICONS.shield, "Verified professionals"],
            [ICONS.lock, "Private and confidential"],
            [ICONS.globe, "Your language"],
          ].map(([d, label]) => (
            <li key={label} className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-primary-light text-primary-dark">
                <Icon d={d} className="h-3.5 w-3.5" />
              </span>
              {label}
            </li>
          ))}
        </ul>
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[290px_minmax(0,1fr)]">
        {/* filters, left side (desktop) */}
        {<aside className="sticky top-24 hidden max-h-[calc(100vh-7rem)] overflow-y-auto rounded-3xl [scrollbar-width:thin] lg:block">{panel}</aside>}

        {/* results */}
        <div className="min-w-0">
          {/* toolbar: search + sort + mobile filter button */}
          {(
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="flex flex-1 items-center gap-2.5 rounded-full bg-white px-4 py-3 ring-1 ring-slate-200 transition focus-within:ring-2 focus-within:ring-primary">
              <Icon d={ICONS.search} className="h-4 w-4 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name or concern"
                className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
              />
              {query && (
                <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="text-slate-400 hover:text-slate-700">
                  <Icon d={ICONS.close} className="h-4 w-4" />
                </button>
              )}
            </label>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:flex-none">
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  aria-label="Sort therapists"
                  className="w-full appearance-none rounded-full bg-white py-3 pl-4 pr-10 text-sm font-medium text-slate-700 outline-none ring-1 ring-slate-200 transition focus:ring-2 focus:ring-primary sm:w-52"
                >
                  {SORTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <Icon d={ICONS.chevron} className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>
              <button
                type="button"
                onClick={() => setDrawer(true)}
                className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white lg:hidden"
              >
                <Icon d={ICONS.filter} className="h-4 w-4" />
                Filters{activeCount ? ` (${activeCount})` : ""}
              </button>
            </div>
          </div>
          )}

          {/* result count + active filter chips */}
          {(
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <p className="mr-1 text-sm text-slate-500" aria-live="polite">
              {loading ? (
                "Loading…"
              ) : (
                <>
                  <span className="font-semibold text-slate-900">{results.length}</span> {results.length === 1 ? "therapist" : "therapists"} available
                </>
              )}
            </p>
            {activeChips.map((c) => (
              <button
                key={c.k}
                type="button"
                onClick={c.remove}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary-light py-1 pl-3 pr-2 text-xs font-medium text-primary-dark transition hover:bg-primary/20"
              >
                {c.label}
                <Icon d={ICONS.close} className="h-3 w-3" />
              </button>
            ))}
            {activeChips.length > 1 && (
              <button type="button" onClick={clearAll} className="px-1 text-xs font-semibold text-slate-500 hover:text-slate-900 hover:underline">
                Clear all
              </button>
            )}
          </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-3xl bg-slate-50 px-6 py-16 text-center ring-1 ring-slate-200/70">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-rose-50 text-rose-500">
                <Icon d={ICONS.alert} className="h-5 w-5" />
              </span>
              <p className="mt-3 text-base font-semibold text-slate-900">{error}</p>
              <button type="button" onClick={() => setReload((n) => n + 1)} className="mt-4 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary hover:text-slate-900">
                Try again
              </button>
            </div>
          ) : results.length === 0 ? (
            <div className="rounded-3xl bg-slate-50 px-6 py-16 text-center ring-1 ring-slate-200/70">
              <p className="text-lg font-semibold text-slate-900">No therapists match yet</p>
              <p className="mt-1 text-sm text-slate-500">Try a different search or remove a filter.</p>
              {(activeCount > 0 || search) && (
                <button type="button" onClick={clearAll} className="mt-4 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:text-primary-dark">
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {results.slice(0, preview ? PREVIEW_COUNT : visible).map((t) => (
                <TherapistCard key={t.id} t={t} booked={!!booked[t.id]} draft={draftBy.get(String(t.id))} onProfile={setProfile} onBook={book} />
              ))}
            </div>
          )}

          {preview && !loading && !error && results.length > 0 && (
            <div className="mt-10 flex flex-col items-center gap-2">
              <a
                href="/doctors"
                className="group inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white"
              >
                See all doctors
                <Icon d={ICONS.arrow} className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </a>
              <p className="text-sm text-slate-500">
                {results.length > PREVIEW_COUNT
                  ? `Showing ${PREVIEW_COUNT} of ${results.length} matching therapists.`
                  : "See every therapist on the doctors page."}
              </p>
            </div>
          )}

          {!preview && !loading && !error && visible < results.length && (
            <div className="mt-10 text-center">
              <button
                type="button"
                onClick={() => setVisible(visible + PAGE)}
                className="group inline-flex items-center gap-2 rounded-full bg-slate-900 px-7 py-3 text-sm font-semibold text-white transition hover:bg-primary hover:text-slate-900"
              >
                Show more
                <Icon d={ICONS.arrow} className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* mobile filter drawer */}
      {drawer && (
        <div className="modal-fade fixed inset-0 z-[110] flex items-end bg-slate-900/50 backdrop-blur-sm lg:hidden" onClick={() => setDrawer(false)}>
          <div className="sheet-up flex max-h-[88vh] w-full flex-col rounded-t-3xl bg-slate-50" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Filters">
            <div className="min-h-0 flex-1 overflow-y-auto p-4">{panel}</div>
            <div className="flex items-center gap-3 border-t border-slate-200 bg-white px-4 py-3">
              <button type="button" onClick={clearAll} className="rounded-full px-5 py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-300">
                Clear
              </button>
              <button type="button" onClick={() => setDrawer(false)} className="flex-1 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white">
                Show {results.length} {results.length === 1 ? "therapist" : "therapists"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ProfileModal t={profile} booked={profile ? !!booked[profile.id] : false} onClose={closeProfile} onBook={book} />

      {booking && (
        <BookingFlow
          key={booking.id}
          t={booking}
          token={token}
          user={user}
          onClose={closeBooking}
          onAuthExpired={authExpired}
          onDone={() => setBooked((b) => ({ ...b, [booking.id]: true }))}
        />
      )}
    </section>
  );
}
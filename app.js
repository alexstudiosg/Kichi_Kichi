(() => {
  'use strict';

  const DATA = window.EVENT_DATA;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const main = $('#mainContent');
  const STORAGE = {
    profile: 'kichi.profile',
    guest: 'kichi.guest',
    readAlerts: 'kichi.readAlerts',
    reminder: 'kichi.reminderEnabled',
    reminderMinutes: 'kichi.reminderMinutes',
    notified: 'kichi.notified',
    onboarding: 'kichi.onboardingDone'
  };

  const state = {
    view: 'today',
    profile: localStorage.getItem(STORAGE.profile) || '',
    guest: localStorage.getItem(STORAGE.guest) === '1',
    selectedDate: '',
    scheduleSearch: '',
    scheduleCategory: 'All',
    scheduleLocation: 'All',
    peopleSearch: '',
    peopleGroup: 'All',
    onboardingGroup: '',
    readAlerts: new Set(JSON.parse(localStorage.getItem(STORAGE.readAlerts) || '[]')),
    reminderEnabled: localStorage.getItem(STORAGE.reminder) === '1',
    reminderMinutes: Number(localStorage.getItem(STORAGE.reminderMinutes) || 30),
    notified: new Set(JSON.parse(localStorage.getItem(STORAGE.notified) || '[]')),
    deferredInstallPrompt: null,
    swRegistration: null
  };

  const dateFormatter = new Intl.DateTimeFormat('en-SG', { timeZone: DATA.meta.timezone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const shortDateFormatter = new Intl.DateTimeFormat('en-SG', { timeZone: DATA.meta.timezone, weekday: 'short', day: 'numeric', month: 'short' });
  const tabDateFormatter = new Intl.DateTimeFormat('en-SG', { timeZone: DATA.meta.timezone, weekday: 'short', day: 'numeric' });

  function escapeHTML(value = '') {
    return String(value).replace(/[&<>'"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[ch]));
  }

  function nl2br(value = '') {
    return escapeHTML(value).replace(/\n/g, '<br>');
  }

  function initials(name = '') {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }

  function slug(value = '') {
    return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  function getSGNow() {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: DATA.meta.timezone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date());
    const p = Object.fromEntries(parts.filter(x => x.type !== 'literal').map(x => [x.type, x.value]));
    return {
      date: `${p.year}-${p.month}-${p.day}`,
      minutes: Number(p.hour) * 60 + Number(p.minute),
      seconds: Number(p.second)
    };
  }

  function dateObject(date) {
    return new Date(`${date}T12:00:00+08:00`);
  }

  function dateLabel(date, short = false) {
    return (short ? shortDateFormatter : dateFormatter).format(dateObject(date));
  }

  function dateTabLabel(date) {
    return tabDateFormatter.format(dateObject(date)).replace(',', '');
  }

  function focusDate() {
    const now = getSGNow();
    if (DATA.meta.dates.includes(now.date)) return now.date;
    if (now.date < DATA.meta.dates[0]) return DATA.meta.dates[0];
    return DATA.meta.dates[DATA.meta.dates.length - 1];
  }

  state.selectedDate = focusDate();

  function eventTimestamp(event) {
    if (event.timeMinutes == null) return null;
    return `${event.date}T${String(Math.floor(event.timeMinutes / 60)).padStart(2, '0')}:${String(event.timeMinutes % 60).padStart(2, '0')}:00+08:00`;
  }

  function eventStatus(event) {
    const now = getSGNow();
    if (event.date < now.date) return 'completed';
    if (event.date > now.date) return 'upcoming';
    const minute = event.timeMinutes == null ? Math.floor(event.sortMinutes) : event.timeMinutes;
    if (minute > now.minutes) return 'upcoming';
    const sameDay = DATA.events
      .filter(e => e.date === event.date && e.timeMinutes != null)
      .sort((a, b) => a.timeMinutes - b.timeMinutes || a.sourceRow - b.sourceRow);
    const later = sameDay.find(e => e.timeMinutes > minute);
    const end = later ? later.timeMinutes : minute + 45;
    if (now.minutes < end && now.minutes >= minute) return 'now';
    return 'completed';
  }

  function statusLabel(status) {
    return ({ now: 'Happening now', upcoming: 'Coming up', completed: 'Completed', following: 'Following' })[status] || status;
  }

  function categoryIcon(category) {
    return ({
      'Performance': '♪', 'Briefing': '◫', 'Setup': '⌂', 'Lucky Draw': '✦', 'Culinary': '◒',
      'Media': '◎', 'Run': '↗', 'Guest Experience': '☺', 'Movement': '→', 'Break': '☕',
      'Event': '★', 'Operations': '•'
    })[category] || '•';
  }

  function currentPerson() {
    return DATA.people.find(p => p.name === state.profile) || null;
  }

  function assignmentsFor(name) {
    return DATA.events.filter(e => e.people.includes(name));
  }

  function dancerSlotsFor(name) {
    return DATA.dancerSlots.filter(slot => slot.dancers.includes(name));
  }

  function dancerSlotForEvent(event) {
    return event.dancerSlotId ? DATA.dancerSlots.find(d => d.id === event.dancerSlotId) : null;
  }

  function isMine(event) {
    return Boolean(state.profile && event.people.includes(state.profile));
  }

  function peopleSummary(event) {
    if (!event.people.length) return '';
    const names = event.people.slice(0, 3);
    const rest = event.people.length - names.length;
    return `${names.join(', ')}${rest > 0 ? ` +${rest} more` : ''}`;
  }

  function avatarsHTML(names, max = 4) {
    return `<div class="avatar-stack">${names.slice(0, max).map(name => {
      const person = DATA.people.find(p => p.name === name);
      return `<span class="mini-avatar" title="${escapeHTML(name)}" style="${person?.externalDancer ? 'background:#fff0f1;color:#c92d38' : ''}">${initials(name)}</span>`;
    }).join('')}</div>`;
  }

  function eventCard(event) {
    const status = eventStatus(event);
    const dancer = dancerSlotForEvent(event);
    const own = isMine(event);
    const displayStatus = event.timeMinutes == null ? 'following' : status;
    const people = peopleSummary(event);
    return `
      <article class="event-card ${own ? 'is-mine' : ''} ${status === 'now' ? 'live' : ''}">
        <button class="event-body schedule-row" data-event="${event.id}" aria-label="Open ${escapeHTML(event.title)} details">
          <span class="event-category-icon" aria-hidden="true">${categoryIcon(event.category)}</span>
          <span class="event-main-copy">
            <span class="event-meta-row">
              <strong class="event-time-inline">${escapeHTML(event.timeLabel)}</strong>
              <span class="status-text ${displayStatus}">${statusLabel(displayStatus)}</span>
              ${own ? '<span class="mine-tag">My assignment</span>' : ''}
            </span>
            <span class="event-category-label">${escapeHTML(event.category)}</span>
            <span class="event-title">${escapeHTML(event.title)}</span>
            <span class="event-location"><span aria-hidden="true">⌖</span><span>${escapeHTML(event.location)}</span></span>
            ${dancer ? `<span class="event-capacity"><span class="capacity-chip ${dancer.openSlots ? 'open' : 'complete'}">${dancer.dancers.length}/${dancer.required} dancers${dancer.openSlots ? ` · ${dancer.openSlots} open` : ''}</span></span>` : ''}
            ${people ? `<span class="event-people-text">${escapeHTML(people)}</span>` : ''}
          </span>
          <span class="row-chevron" aria-hidden="true">›</span>
        </button>
      </article>`;
  }

  function scheduleTimeline(events) {
    if (!events.length) return emptyCard('No schedule items found', 'Try another date or clear the search field.');
    return `<div class="schedule-list">${events.map(eventCard).join('')}</div>`;
  }

  function emptyCard(title, text, action = '') {
    return `<div class="empty-card"><div class="empty-icon">◌</div><h2>${escapeHTML(title)}</h2><p>${escapeHTML(text)}</p>${action}</div>`;
  }

  function nextEvent(filter = () => true) {
    const now = getSGNow();
    return DATA.events
      .filter(e => e.timeMinutes != null && filter(e))
      .filter(e => e.date > now.date || (e.date === now.date && e.timeMinutes >= now.minutes))
      .sort((a, b) => a.date.localeCompare(b.date) || a.timeMinutes - b.timeMinutes || a.sourceRow - b.sourceRow)[0] || null;
  }

  function liveEvent() {
    const now = getSGNow();
    const todays = DATA.events.filter(e => e.date === now.date && e.timeMinutes != null)
      .sort((a, b) => a.timeMinutes - b.timeMinutes || a.sourceRow - b.sourceRow);
    return [...todays].reverse().find(e => e.timeMinutes <= now.minutes && eventStatus(e) === 'now') || null;
  }

  function renderToday() {
    const now = getSGNow();
    const today = DATA.meta.dates.includes(now.date) ? now.date : focusDate();
    const person = currentPerson();
    const live = liveEvent();
    const upcoming = nextEvent();
    const myNext = person ? nextEvent(e => e.people.includes(person.name)) : null;
    const todaysEvents = DATA.events.filter(e => e.date === today)
      .sort((a, b) => a.sortMinutes - b.sortMinutes || a.sourceRow - b.sourceRow);
    const preview = DATA.meta.dates.includes(now.date)
      ? todaysEvents.filter(e => eventStatus(e) !== 'completed').slice(0, 6)
      : todaysEvents.slice(0, 6);
    const unread = unreadAlerts();

    return `
      <div class="page">
        <section class="hero-card">
          <div class="hero-copy">
            <p class="eyebrow">Ichiban Boshi × Kichi Kichi</p>
            <h1>${person ? `Welcome, ${escapeHTML(person.name)}` : 'Everything you need, in one clear schedule.'}</h1>
            <p>${person ? `Your ${escapeHTML(person.role)} assignments are highlighted, while the complete event schedule remains available to everyone.` : 'Choose your name for a personalised view, reminders and highlighted assignments. You can still see the full schedule at any time.'}</p>
            <div class="action-row">
              ${person ? '<button class="primary-button" data-view="mine">View my schedule</button>' : '<button class="primary-button" data-action="choose-profile">Choose my name</button>'}
              <a class="secondary-button" href="${DATA.meta.officialUrl}" target="_blank" rel="noopener">Official event page ↗</a>
            </div>
          </div>
          <img class="hero-logo" src="./collab-logo.png" alt="Ichiban Boshi and Kichi Kichi collaboration logo">
        </section>

        <section class="section grid-2">
          <div class="info-card">
            <p class="eyebrow">${person ? 'Your next assignment' : 'Personalised schedule'}</p>
            ${person && myNext ? compactEvent(myNext, true) : person ? '<h2>No more assigned duties</h2><p class="lead">Your recorded assignments are complete. The full event schedule is still available.</p>' : '<h2>Find your role in seconds</h2><p class="lead">Select your team and name once. The app remembers your choice on this device.</p><div class="action-row"><button class="secondary-button" data-action="choose-profile">Get started</button></div>'}
          </div>
          <div class="info-card">
            <p class="eyebrow">${live ? 'Happening now' : 'Coming up'}</p>
            ${compactEvent(live || upcoming, false)}
          </div>
        </section>

        <section class="section">
          <div class="section-head">
            <div><h2>${dateLabel(today, true)}</h2><p>${preview.length ? 'The next key activities at a glance.' : 'No remaining activities for this day.'}</p></div>
            <button class="text-button" data-view="schedule" data-date="${today}">See full schedule</button>
          </div>
          ${scheduleTimeline(preview)}
        </section>

        <section class="section">
          <div class="section-head"><div><h2>Important updates</h2><p>${unread.length} item${unread.length === 1 ? '' : 's'} still need attention.</p></div><button class="text-button" data-action="open-alerts">View all</button></div>
          ${alertList(unread.slice(0, 3), true)}
        </section>
      </div>`;
  }

  function compactEvent(event, mine) {
    if (!event) return '<h2>Event schedule complete</h2><p class="lead">Open the full schedule to review all activities.</p>';
    return `
      <span class="status-pill ${eventStatus(event)}">${statusLabel(eventStatus(event))}</span>
      <h2 style="margin:13px 0 7px">${escapeHTML(event.title)}</h2>
      <p class="lead">${dateLabel(event.date, true)} · ${escapeHTML(event.timeLabel)}<br>${escapeHTML(event.location)}</p>
      <div class="action-row"><button class="secondary-button" data-event="${event.id}">${mine ? 'Open assignment' : 'Open details'}</button></div>`;
  }

  function renderMine() {
    const person = currentPerson();
    if (!person) {
      return `<div class="page"><div class="page-header"><div><p class="eyebrow">My Schedule</p><h1>Choose your name</h1><p class="lead">Your assignments will be highlighted here without hiding the full schedule.</p></div></div>${emptyCard('Set up your personalised view', 'Choose your team and name. It only takes a few seconds.', '<button class="primary-button" data-action="choose-profile">Choose my name</button>')}</div>`;
    }
    const events = assignmentsFor(person.name).sort((a, b) => a.date.localeCompare(b.date) || a.sortMinutes - b.sortMinutes || a.sourceRow - b.sourceRow);
    const grouped = DATA.meta.dates.map(date => ({ date, events: events.filter(e => e.date === date) })).filter(g => g.events.length);
    return `
      <div class="page">
        <div class="page-header">
          <div><p class="eyebrow">My Schedule</p><h1>${escapeHTML(person.name)}</h1><p class="lead">${escapeHTML(person.role)} · ${events.length} recorded assignment${events.length === 1 ? '' : 's'}</p></div>
          <button class="secondary-button" data-action="choose-profile">Switch profile</button>
        </div>
        <div class="info-card profile-summary profile-summary-card">
          <div class="avatar ${person.externalDancer ? 'external' : ''}">${initials(person.name)}</div>
          <div class="profile-copy">
            <div class="profile-title-row"><h3>${escapeHTML(person.name)}</h3><span class="role-chip">${escapeHTML(person.role)}</span></div>
            <p>${escapeHTML(person.description)}</p>
          </div>
        </div>
        ${grouped.length ? grouped.map(group => `<section class="section"><div class="day-heading"><h2>${dateLabel(group.date, true)}</h2><span>${group.events.length} assignment${group.events.length === 1 ? '' : 's'}</span></div>${scheduleTimeline(group.events)}</section>`).join('') : emptyCard('No assignments found', 'Your name does not appear in the latest schedule. You can still open the full schedule.')}
      </div>`;
  }

  function renderSchedule() {
    const events = DATA.events
      .filter(e => e.date === state.selectedDate)
      .filter(e => {
        const q = state.scheduleSearch.toLowerCase().trim();
        if (!q) return true;
        return [e.title, e.category, e.location, e.peopleText, e.responsibility, e.remarks, ...e.people].join(' ').toLowerCase().includes(q);
      })
      .sort((a, b) => a.sortMinutes - b.sortMinutes || a.sourceRow - b.sourceRow);
    return `
      <div class="page schedule-page">
        <div class="page-header compact-page-header"><div><p class="eyebrow">Full Schedule</p><h1>All event activities</h1><p class="lead">See what is happening across every venue. Your own assignments are clearly marked.</p></div></div>
        <div class="segmented date-tabs" role="tablist" aria-label="Select event date">
          ${DATA.meta.dates.map(date => `<button class="${date === state.selectedDate ? 'active' : ''}" data-date="${date}" role="tab" aria-selected="${date === state.selectedDate}">${dateTabLabel(date)}</button>`).join('')}
        </div>
        <div class="toolbar schedule-toolbar">
          <label class="search-box"><span class="sr-only">Search the schedule</span><input id="scheduleSearch" type="search" placeholder="Search activity, person or location" value="${escapeHTML(state.scheduleSearch)}"></label>
        </div>
        <div class="schedule-summary"><span>${dateLabel(state.selectedDate, true)}</span><strong>${events.length} item${events.length === 1 ? '' : 's'}</strong></div>
        <section class="schedule-section">
          ${scheduleTimeline(events)}
        </section>
      </div>`;
  }

  function peopleGroups() {
    return ['All', ...new Set(DATA.people.map(p => p.group))];
  }

  function filteredPeople() {
    const query = state.peopleSearch.toLowerCase().trim();
    return DATA.people
      .filter(p => state.peopleGroup === 'All' || p.group === state.peopleGroup || (state.peopleGroup === 'External Dancers' && p.externalDancer))
      .filter(p => !query || [p.name, p.role, p.group, p.description].join(' ').toLowerCase().includes(query))
      .sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
  }

  function peopleResultsHTML() {
    const people = filteredPeople();
    if (!people.length) return emptyCard('No matching people', 'Try another name, role or team.');
    return people.map(personCard).join('');
  }

  function dancerSummaryHTML() {
    if (state.peopleGroup !== 'All' && state.peopleGroup !== 'External Dancers') return '';
    const required = DATA.dancerSlots.reduce((sum, slot) => sum + slot.required, 0);
    const assigned = DATA.dancerSlots.reduce((sum, slot) => sum + slot.dancers.length, 0);
    const open = DATA.dancerSlots.reduce((sum, slot) => sum + slot.openSlots, 0);
    return `<section class="dancer-summary-strip" aria-label="External dancer staffing summary">
      <div><strong>${required}</strong><span>slots required</span></div>
      <div><strong>${assigned}</strong><span>assigned</span></div>
      <div class="open"><strong>${open}</strong><span>still open</span></div>
    </section>`;
  }

  function updatePeopleResults() {
    const grid = $('#peopleResults');
    const count = $('#peopleCount');
    const heading = $('#peopleHeading');
    const summary = $('#dancerSummary');
    const people = filteredPeople();
    if (grid) grid.innerHTML = people.length ? people.map(personCard).join('') : emptyCard('No matching people', 'Try another name, role or team.');
    if (count) count.textContent = `${people.length} profile${people.length === 1 ? '' : 's'}`;
    if (heading) heading.textContent = state.peopleGroup === 'All' ? 'All people' : state.peopleGroup;
    if (summary) summary.innerHTML = dancerSummaryHTML();
  }

  function renderPeople() {
    const groups = peopleGroups();
    const people = filteredPeople();
    return `
      <div class="page people-page">
        <div class="page-header"><div><p class="eyebrow">People & Roles</p><h1>Know who is responsible</h1><p class="lead">Dancers are clearly labelled as external performers and are not presented as RE&amp;S personnel.</p></div></div>
        <div class="toolbar people-toolbar"><label class="search-box"><span class="sr-only">Search people</span><input id="peopleSearch" type="search" inputmode="search" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Search name or role" value="${escapeHTML(state.peopleSearch)}"></label></div>
        <label class="team-filter-control" for="peopleGroupSelect">
          <span>Filter by team</span>
          <select id="peopleGroupSelect" aria-label="Filter people by team">
            ${groups.map(g => `<option value="${escapeHTML(g)}" ${g === state.peopleGroup ? 'selected' : ''}>${escapeHTML(g === 'All' ? 'All teams' : g)}</option>`).join('')}
          </select>
        </label>
        <div id="dancerSummary">${dancerSummaryHTML()}</div>
        <section class="section people-section">
          <div class="section-head"><div><h2 id="peopleHeading">${state.peopleGroup === 'All' ? 'All people' : escapeHTML(state.peopleGroup)}</h2><p id="peopleCount">${people.length} profile${people.length === 1 ? '' : 's'}</p></div></div>
          <div class="people-grid" id="peopleResults">${people.length ? people.map(personCard).join('') : emptyCard('No matching people', 'Try another name, role or team.')}</div>
        </section>
      </div>`;
  }

  function personCard(person) {
    const assignments = assignmentsFor(person.name);
    return `<button class="person-card" data-person="${escapeHTML(person.name)}">
      <div class="profile-summary"><div class="avatar ${person.externalDancer ? 'external' : ''}">${initials(person.name)}</div><div><h3>${escapeHTML(person.name)}</h3><span class="role-chip ${person.externalDancer ? 'external' : ''}">${escapeHTML(person.group)}</span></div></div>
      <p class="role">${escapeHTML(person.role)}</p>
      <footer><span>${person.externalDancer ? `${dancerSlotsFor(person.name).length} dance slot${dancerSlotsFor(person.name).length === 1 ? '' : 's'} · ` : ''}${assignments.length} total assignment${assignments.length === 1 ? '' : 's'}</span><span>View details ›</span></footer>
    </button>`;
  }

  function renderLocations() {
    const entries = Object.keys(DATA.locations).filter(loc => DATA.events.some(e => e.location === loc));
    return `
      <div class="page">
        <div class="page-header"><div><p class="eyebrow">Locations</p><h1>Follow the event across every venue</h1><p class="lead">See what is happening at each location and open directions when available.</p></div></div>
        <div class="locations-grid">${entries.map(loc => {
          const events = DATA.events.filter(e => e.location === loc);
          const dates = [...new Set(events.map(e => e.date))];
          const next = nextEvent(e => e.location === loc);
          const map = DATA.locations[loc]?.map;
          return `<article class="location-card">
            <p class="eyebrow">${events.length} activities</p><h3>${escapeHTML(loc)}</h3>
            <p>${dates.map(d => dateLabel(d, true)).join(' · ')}</p>
            <div class="location-meta">${next ? `<span class="status-pill upcoming">Next: ${escapeHTML(next.timeLabel)}</span>` : '<span class="status-pill completed">Schedule complete</span>'}</div>
            ${next ? `<p><strong>${escapeHTML(next.title)}</strong></p>` : ''}
            <div class="action-row"><button class="secondary-button" data-location-view="${escapeHTML(loc)}">View schedule</button>${map ? `<a class="quiet-button" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(map)}">Directions ↗</a>` : ''}</div>
          </article>`;
        }).join('')}</div>
      </div>`;
  }

  function render() {
    const active = document.activeElement;
    const restoreInput = active && active.id && ['scheduleSearch', 'peopleSearch'].includes(active.id) ? { id: active.id, start: active.selectionStart, end: active.selectionEnd } : null;
    const views = { today: renderToday, mine: renderMine, schedule: renderSchedule, people: renderPeople, locations: renderLocations };
    main.innerHTML = (views[state.view] || renderToday)();
    $$('.nav-item').forEach(btn => btn.classList.toggle('active', btn.dataset.view === state.view));
    updateProfileUI();
    bindDynamicInputs();
    if (restoreInput) {
      const field = document.getElementById(restoreInput.id);
      if (field) { field.focus(); field.setSelectionRange(restoreInput.start, restoreInput.end); }
    } else {
      main.focus({ preventScroll: true });
    }
  }

  function bindDynamicInputs() {
    const scheduleSearch = $('#scheduleSearch');
    if (scheduleSearch) scheduleSearch.addEventListener('input', debounce(e => { state.scheduleSearch = e.target.value; render(); }, 90));

    const peopleSearch = $('#peopleSearch');
    if (peopleSearch) {
      let frame = 0;
      peopleSearch.addEventListener('input', e => {
        state.peopleSearch = e.target.value;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(updatePeopleResults);
      });
    }

    const peopleGroupSelect = $('#peopleGroupSelect');
    if (peopleGroupSelect) peopleGroupSelect.addEventListener('change', e => {
      state.peopleGroup = e.target.value;
      updatePeopleResults();
    });
  }

  function debounce(fn, delay) {
    let timer;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); };
  }

  function navigate(view, date) {
    state.view = view;
    if (date) state.selectedDate = date;
    render();
    main.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openEvent(id) {
    const event = DATA.events.find(e => e.id === id);
    if (!event) return;
    const dancer = dancerSlotForEvent(event);
    const assigned = event.people.map(name => DATA.people.find(p => p.name === name)).filter(Boolean);
    $('#detailContent').innerHTML = `
      <p class="eyebrow">${escapeHTML(event.category)}</p>
      <h2 id="detailTitle">${escapeHTML(event.title)}</h2>
      <p class="lead">${dateLabel(event.date)} · ${escapeHTML(event.timeLabel)}<br>${escapeHTML(event.location)}</p>
      <div class="detail-meta">
        <span class="status-pill ${event.timeMinutes == null ? 'following' : eventStatus(event)}">${statusLabel(event.timeMinutes == null ? 'following' : eventStatus(event))}</span>
        ${isMine(event) ? '<span class="role-chip external">My assignment</span>' : ''}
        ${dancer ? `<span class="capacity-chip ${dancer.openSlots ? 'open' : 'complete'}">${dancer.dancers.length}/${dancer.required} dancers${dancer.openSlots ? ` · ${dancer.openSlots} open` : ''}</span>` : ''}
      </div>
      ${dancer ? `<section class="detail-section"><h3>External dancers</h3><div class="assignment-list">${dancer.dancers.map(name => assignmentPersonHTML(DATA.people.find(p => p.name === name) || { name, role: 'External Dancer', externalDancer: true })).join('')}${dancer.openSlots ? `<div class="assignment-person"><div class="avatar external">+</div><div><strong>${dancer.openSlots} position${dancer.openSlots > 1 ? 's' : ''} still open</strong><div class="people-label">External dancer required</div></div></div>` : ''}</div><p style="margin-top:12px"><strong>Call time:</strong> ${escapeHTML(dancer.callTime || 'Use the previous call time / confirm with event lead')}<br><strong>Event type:</strong> ${escapeHTML(dancer.eventType || 'Dance performance')}</p></section>` : ''}
      ${assigned.length ? `<section class="detail-section"><h3>People involved</h3><div class="assignment-list">${assigned.map(assignmentPersonHTML).join('')}</div></section>` : ''}
      ${event.responsibility ? `<section class="detail-section"><h3>Responsibilities and task allocation</h3><p>${nl2br(event.responsibility)}</p></section>` : ''}
      ${event.peopleText ? `<section class="detail-section"><h3>People listed in the source schedule</h3><p>${nl2br(event.peopleText)}</p></section>` : ''}
      ${event.remarks ? `<section class="detail-section"><h3>Remarks</h3><p>${nl2br(event.remarks)}</p></section>` : ''}
      <div class="action-row detail-section">
        ${event.timeMinutes != null ? `<button class="primary-button" data-add-calendar="${event.id}">Add to calendar</button>` : ''}
        ${DATA.locations[event.location]?.map ? `<a class="secondary-button" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(DATA.locations[event.location].map)}">Directions ↗</a>` : ''}
      </div>`;
    showOverlay('detailOverlay');
  }

  function assignmentPersonHTML(person) {
    return `<button class="assignment-person" data-person="${escapeHTML(person.name)}"><div class="avatar ${person.externalDancer ? 'external' : ''}">${initials(person.name)}</div><div style="text-align:left"><strong>${escapeHTML(person.name)}</strong><div class="people-label">${escapeHTML(person.role)}</div></div></button>`;
  }

  function openPerson(name) {
    const person = DATA.people.find(p => p.name === name);
    if (!person) return;
    const assignments = assignmentsFor(name).sort((a, b) => a.date.localeCompare(b.date) || a.sortMinutes - b.sortMinutes);
    $('#detailContent').innerHTML = `
      <div class="profile-summary"><div class="avatar ${person.externalDancer ? 'external' : ''}">${initials(person.name)}</div><div><p class="eyebrow">${escapeHTML(person.group)}</p><h2 id="detailTitle" style="margin-bottom:4px">${escapeHTML(person.name)}</h2><p class="lead">${escapeHTML(person.role)}</p></div></div>
      <section class="detail-section"><h3>Role overview</h3><p>${escapeHTML(person.description)}</p>${person.externalDancer ? `<span class="role-chip external">External dancer — not listed as RE&amp;S personnel</span><p style="margin-top:12px"><strong>${dancerSlotsFor(person.name).length}</strong> dance slot${dancerSlotsFor(person.name).length === 1 ? '' : 's'} assigned.</p>` : ''}</section>
      <section class="detail-section"><h3>Schedule assignments</h3>${assignments.length ? assignments.map(e => `<button class="assignment-person" data-event="${e.id}"><div class="avatar">${String(new Date(`${e.date}T12:00:00`).getDate())}</div><div style="text-align:left"><strong>${escapeHTML(e.title)}</strong><div class="people-label">${dateLabel(e.date, true)} · ${escapeHTML(e.timeLabel)} · ${escapeHTML(e.location)}</div></div></button>`).join('') : '<p>No assignment found in the latest schedule.</p>'}</section>
      ${state.profile !== person.name ? `<div class="action-row detail-section"><button class="primary-button" data-set-profile="${escapeHTML(person.name)}">Use this as my profile</button></div>` : '<div class="note detail-section">This is your current personalised profile.</div>'}`;
    showOverlay('detailOverlay');
  }

  function openOnboarding(reset = false) {
    if (reset) state.onboardingGroup = '';
    renderOnboarding();
    showOverlay('onboardingOverlay');
  }

  function renderOnboarding() {
    const content = $('#onboardingContent');
    if (!state.onboardingGroup) {
      const groups = [...new Set(DATA.people.map(p => p.group))];
      content.innerHTML = `
        <div class="onboarding-hero"><img src="./collab-logo.png" alt=""><h2 id="onboardingTitle">Which team or role are you in?</h2><p>Choose a group first. You will select your name on the next screen.</p></div>
        <div class="choice-grid">${groups.map(group => {
          const count = DATA.people.filter(p => p.group === group || (group === 'External Dancers' && p.externalDancer)).length;
          return `<button class="choice-card" data-onboarding-group="${escapeHTML(group)}"><strong>${escapeHTML(group)}</strong><small>${count} ${count === 1 ? 'person' : 'people'}</small></button>`;
        }).join('')}</div>
        <div class="onboarding-footer"><button class="back-button" data-action="continue-as-guest">View full schedule without selecting a name</button></div>`;
      return;
    }
    const people = DATA.people.filter(p => p.group === state.onboardingGroup || (state.onboardingGroup === 'External Dancers' && p.externalDancer)).sort((a, b) => a.name.localeCompare(b.name));
    content.innerHTML = `
      <button class="back-button" data-action="onboarding-back">‹ Back to teams</button>
      <div class="onboarding-hero"><h2 id="onboardingTitle">Select your name</h2><p>${escapeHTML(state.onboardingGroup)} · Your full schedule remains visible after setup.</p></div>
      <div class="choice-grid">${people.map(p => `<button class="choice-card" data-set-profile="${escapeHTML(p.name)}"><strong>${escapeHTML(p.name)}</strong><small>${escapeHTML(p.role)}</small></button>`).join('')}</div>`;
  }

  function setProfile(name) {
    const person = DATA.people.find(p => p.name === name);
    if (!person) return;
    state.profile = name;
    state.guest = false;
    localStorage.setItem(STORAGE.profile, name);
    localStorage.removeItem(STORAGE.guest);
    localStorage.setItem(STORAGE.onboarding, '1');
    hideOverlay('onboardingOverlay');
    hideOverlay('detailOverlay');
    updateProfileUI();
    toast(`Welcome, ${name}`, 'Your assignments are now highlighted.');
    navigate('today');
  }

  function continueAsGuest() {
    state.profile = '';
    state.guest = true;
    localStorage.removeItem(STORAGE.profile);
    localStorage.setItem(STORAGE.guest, '1');
    localStorage.setItem(STORAGE.onboarding, '1');
    hideOverlay('onboardingOverlay');
    updateProfileUI();
    navigate('schedule');
  }

  function updateProfileUI() {
    $('#profileInitial').textContent = state.profile ? initials(state.profile) : '⋯';
    $('#profileButton').setAttribute('aria-label', state.profile ? `${state.profile} profile and settings` : 'Profile and settings');
  }

  function unreadAlerts() {
    return DATA.alerts.filter(a => !state.readAlerts.has(a.id));
  }

  function alertList(alerts, compact = false) {
    if (!alerts.length) return `<div class="info-card"><strong>You're all caught up.</strong><p style="margin:6px 0 0;color:var(--muted)">There are no unread operational updates.</p></div>`;
    return `<div class="alert-list">${alerts.map(a => `<article class="alert-card ${state.readAlerts.has(a.id) ? 'read' : 'unread'}"><span class="alert-dot"></span><div><h3>${escapeHTML(a.title)}</h3><p>${escapeHTML(a.message)}</p></div><button data-alert="${a.id}">${state.readAlerts.has(a.id) ? 'Read' : 'Mark read'}</button></article>`).join('')}</div>`;
  }

  function markAlertRead(id) {
    state.readAlerts.add(id);
    localStorage.setItem(STORAGE.readAlerts, JSON.stringify([...state.readAlerts]));
    updateBadge();
    if (!$('#panelOverlay').hidden && $('#panelTitle').textContent === 'Notifications') openAlerts();
    else render();
  }

  function markAllAlertsRead() {
    DATA.alerts.forEach(a => state.readAlerts.add(a.id));
    localStorage.setItem(STORAGE.readAlerts, JSON.stringify([...state.readAlerts]));
    updateBadge();
    openAlerts();
  }

  async function updateBadge() {
    const count = unreadAlerts().length;
    const badge = $('#headerBadge');
    badge.textContent = count;
    badge.hidden = count === 0;
    try {
      if ('setAppBadge' in navigator) {
        if (count) await navigator.setAppBadge(count);
        else await navigator.clearAppBadge();
      }
    } catch (_) { /* Badge support is optional. */ }
  }

  function openAlerts() {
    $('#panelTitle').textContent = 'Notifications';
    $('#panelContent').innerHTML = `
      <div class="settings-card"><div class="profile-summary"><div class="avatar external">${unreadAlerts().length}</div><div><h3>Operational updates</h3><p>Only unresolved items count toward the app icon badge.</p></div></div>${unreadAlerts().length ? '<div class="action-row"><button class="secondary-button" data-action="mark-all-read">Mark all as read</button></div>' : ''}</div>
      ${alertList(DATA.alerts)}
      <div class="note" style="margin-top:12px">The current three updates come directly from gaps or unclear wording in the latest spreadsheet: two open dancer positions and one greeter name to confirm.</div>`;
    showOverlay('panelOverlay');
  }

  function openSettings() {
    const person = currentPerson();
    const permission = 'Notification' in window ? Notification.permission : 'unsupported';
    $('#panelTitle').textContent = 'Profile & Settings';
    $('#panelContent').innerHTML = `
      <div class="settings-card">
        <div class="profile-summary"><div class="avatar ${person?.externalDancer ? 'external' : ''}">${person ? initials(person.name) : '⋯'}</div><div><h3>${person ? escapeHTML(person.name) : 'No profile selected'}</h3><p>${person ? escapeHTML(person.role) : 'Choose a name for personalised assignments.'}</p></div></div>
        <div class="action-row"><button class="secondary-button" data-action="choose-profile">${person ? 'Switch profile' : 'Choose my name'}</button></div>
      </div>
      <div class="settings-card">
        <h3>Gentle reminders</h3>
        <div class="settings-row"><div><h3>Assignment reminders</h3><p>Show one notification before your assigned activity.</p></div><button class="toggle ${state.reminderEnabled ? 'on' : ''}" aria-label="Toggle assignment reminders" data-action="toggle-reminders"></button></div>
        <div class="settings-row"><div><h3>Reminder time</h3><p>Currently ${state.reminderMinutes} minutes before.</p></div><select id="reminderMinutes" aria-label="Reminder time"><option value="15" ${state.reminderMinutes === 15 ? 'selected' : ''}>15 min</option><option value="30" ${state.reminderMinutes === 30 ? 'selected' : ''}>30 min</option><option value="60" ${state.reminderMinutes === 60 ? 'selected' : ''}>60 min</option></select></div>
        <div class="settings-row"><div><h3>Phone notification permission</h3><p>${permission === 'granted' ? 'Allowed on this device.' : permission === 'denied' ? 'Blocked in device settings.' : permission === 'unsupported' ? 'Not supported in this browser.' : 'Not enabled yet.'}</p></div><button class="text-button" data-action="enable-notifications">${permission === 'granted' ? 'Test' : 'Enable'}</button></div>
        <div class="note">The static PWA can remind you while it is active and can receive full background push notifications after an optional notification service is connected.</div>
      </div>
      <div class="settings-card">
        <h3>App</h3>
        <div class="settings-row"><div><h3>Install on Home Screen</h3><p>Launch full-screen with the custom IBB × Kichi icon and badge.</p></div><button class="text-button" data-action="install-app">Install</button></div>
        <div class="settings-row"><div><h3>Official event page</h3><p>Open the complete public event information.</p></div><a class="text-button" href="${DATA.meta.officialUrl}" target="_blank" rel="noopener">Open ↗</a></div>
        <div class="settings-row"><div><h3>Latest source</h3><p>${escapeHTML(DATA.meta.source)}<br>Updated ${escapeHTML(DATA.meta.lastUpdated)}</p></div></div>
      </div>
      <div class="settings-card"><button class="quiet-button" style="width:100%" data-action="reset-app">Reset profile and settings</button></div>`;
    showOverlay('panelOverlay');
    const select = $('#reminderMinutes');
    if (select) select.addEventListener('change', e => {
      state.reminderMinutes = Number(e.target.value);
      localStorage.setItem(STORAGE.reminderMinutes, String(state.reminderMinutes));
      openSettings();
    });
  }

  function showOverlay(id) {
    const el = document.getElementById(id);
    el.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function hideOverlay(id) {
    const el = document.getElementById(id);
    el.hidden = true;
    if ($$('.overlay:not([hidden])').length === 0) document.body.style.overflow = '';
  }

  function toast(title, text = '') {
    const region = $('#toastRegion');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<strong>${escapeHTML(title)}</strong>${text ? `<small>${escapeHTML(text)}</small>` : ''}`;
    region.appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }

  function createICS(event) {
    const start = new Date(eventTimestamp(event));
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    const stamp = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const description = [event.responsibility, event.remarks].filter(Boolean).join('\n\n').replace(/\n/g, '\\n').replace(/,/g, '\,');
    const content = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//IBB Kichi//Event Schedule//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      `UID:${event.id}@ibb-kichi`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
      `SUMMARY:${event.title.replace(/,/g, '\\,')}`, `LOCATION:${event.location.replace(/,/g, '\\,')}`, `DESCRIPTION:${description}`,
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n');
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug(event.title)}-${event.date}.ics`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    toast('Calendar file created', 'Open it to add this activity to your calendar.');
  }

  async function enableNotifications(testOnly = false) {
    if (!('Notification' in window)) {
      toast('Notifications are not supported', 'Try the installed app on a modern phone browser.');
      return;
    }
    let permission = Notification.permission;
    if (permission !== 'granted' && !testOnly) permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      toast('Notifications not enabled', 'You can change this later in your phone settings.');
      return;
    }
    const registration = state.swRegistration || await navigator.serviceWorker?.ready;
    if (registration?.showNotification) {
      registration.showNotification('IBB × Kichi Schedule', {
        body: 'Notifications are ready. Reminders will be short and relevant.',
        icon: './icon-192.png', badge: './icon-64.png', tag: 'kichi-test', renotify: false,
        data: { url: './#today' }
      });
    } else {
      new Notification('IBB × Kichi Schedule', { body: 'Notifications are ready.' });
    }
    toast('Test notification sent');
    openSettings();
  }

  function toggleReminders() {
    state.reminderEnabled = !state.reminderEnabled;
    localStorage.setItem(STORAGE.reminder, state.reminderEnabled ? '1' : '0');
    if (state.reminderEnabled && (!('Notification' in window) || Notification.permission !== 'granted')) enableNotifications(false);
    else openSettings();
  }

  async function checkReminders() {
    if (!state.reminderEnabled || !state.profile || !('Notification' in window) || Notification.permission !== 'granted') return;
    const now = getSGNow();
    const next = DATA.events
      .filter(e => e.people.includes(state.profile) && e.timeMinutes != null && e.date === now.date)
      .filter(e => e.timeMinutes >= now.minutes && e.timeMinutes - now.minutes <= state.reminderMinutes)
      .sort((a, b) => a.timeMinutes - b.timeMinutes)[0];
    if (!next || state.notified.has(next.id)) return;
    state.notified.add(next.id);
    localStorage.setItem(STORAGE.notified, JSON.stringify([...state.notified]));
    const reg = state.swRegistration || await navigator.serviceWorker?.ready;
    const body = `${next.timeLabel} · ${next.location}`;
    if (reg?.showNotification) reg.showNotification(`Upcoming assignment: ${next.title}`, { body, icon: './icon-192.png', badge: './icon-64.png', tag: next.id, renotify: false, data: { eventId: next.id, url: './#mine' } });
  }

  async function installApp() {
    if (state.deferredInstallPrompt) {
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      $('#installButton').hidden = true;
      return;
    }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (ios) {
      $('#panelTitle').textContent = 'Add to Home Screen';
      $('#panelContent').innerHTML = `<div class="settings-card"><h3>Install on iPhone or iPad</h3><p>1. Open this page in Safari.<br>2. Tap the Share button.<br>3. Choose <strong>Add to Home Screen</strong>.<br>4. Tap <strong>Add</strong>.</p><div class="note">The installed app uses the custom IBB × Kichi icon, opens full-screen and can display a numbered notification badge.</div></div>`;
      showOverlay('panelOverlay');
    } else {
      toast('Use your browser menu', 'Choose “Install app” or “Add to Home Screen”.');
    }
  }

  function resetApp() {
    if (!confirm('Reset your selected profile, reminder settings and read notifications on this device?')) return;
    Object.values(STORAGE).forEach(key => localStorage.removeItem(key));
    state.profile = ''; state.guest = false; state.readAlerts = new Set(); state.reminderEnabled = false; state.notified = new Set();
    hideOverlay('panelOverlay');
    updateBadge();
    openOnboarding(true);
    render();
  }

  function handleClick(event) {
    const target = event.target.closest('button, a');
    if (!target) return;

    if (target.dataset.view) {
      event.preventDefault();
      navigate(target.dataset.view, target.dataset.date || undefined);
      return;
    }
    if (target.dataset.event) { event.preventDefault(); openEvent(target.dataset.event); return; }
    if (target.dataset.person) { event.preventDefault(); openPerson(target.dataset.person); return; }
    if (target.dataset.date) { state.selectedDate = target.dataset.date; render(); main.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (target.dataset.category) { state.scheduleCategory = target.dataset.category; render(); return; }
    if (target.dataset.locationFilter) { state.scheduleLocation = target.dataset.locationFilter; render(); return; }
    if (target.dataset.peopleGroup) { state.peopleGroup = target.dataset.peopleGroup; render(); return; }
    if (target.dataset.locationView) { state.selectedDate = focusDate(); state.scheduleSearch = target.dataset.locationView; navigate('schedule'); return; }
    if (target.dataset.onboardingGroup) { state.onboardingGroup = target.dataset.onboardingGroup; renderOnboarding(); return; }
    if (target.dataset.setProfile) { setProfile(target.dataset.setProfile); return; }
    if (target.dataset.alert) { markAlertRead(target.dataset.alert); return; }
    if (target.dataset.addCalendar) { createICS(DATA.events.find(e => e.id === target.dataset.addCalendar)); return; }

    const action = target.dataset.action;
    if (!action) return;
    event.preventDefault();
    ({
      'choose-profile': () => { hideOverlay('panelOverlay'); openOnboarding(true); },
      'continue-as-guest': continueAsGuest,
      'onboarding-back': () => { state.onboardingGroup = ''; renderOnboarding(); },
      'open-alerts': openAlerts,
      'mark-all-read': markAllAlertsRead,
      'toggle-reminders': toggleReminders,
      'enable-notifications': () => enableNotifications(Notification.permission === 'granted'),
      'install-app': installApp,
      'reset-app': resetApp
    })[action]?.();
  }

  function setupEvents() {
    document.addEventListener('click', handleClick);
    $('#homeButton').addEventListener('click', () => navigate('today'));
    $('#alertsButton').addEventListener('click', openAlerts);
    $('#profileButton').addEventListener('click', openSettings);
    $('#installButton').addEventListener('click', installApp);
    $('#detailClose').addEventListener('click', () => hideOverlay('detailOverlay'));
    $('#panelClose').addEventListener('click', () => hideOverlay('panelOverlay'));
    ['detailOverlay', 'panelOverlay'].forEach(id => {
      document.getElementById(id).addEventListener('click', e => { if (e.target.id === id) hideOverlay(id); });
    });
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault(); state.deferredInstallPrompt = e; $('#installButton').hidden = false;
    });
    window.addEventListener('appinstalled', () => { $('#installButton').hidden = true; toast('App installed', 'You can now open it from your Home Screen.'); });
    window.addEventListener('hashchange', () => {
      const view = location.hash.replace('#', '');
      if (['today', 'mine', 'schedule', 'people', 'locations'].includes(view)) navigate(view);
    });
    document.addEventListener('focusin', event => {
      if (event.target.matches('input, textarea, select')) document.body.classList.add('keyboard-open');
    });
    document.addEventListener('focusout', event => {
      if (!event.target.matches('input, textarea, select')) return;
      setTimeout(() => {
        if (!document.activeElement || !document.activeElement.matches('input, textarea, select')) document.body.classList.remove('keyboard-open');
      }, 120);
    });
  }

  async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    try {
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
      state.swRegistration = await navigator.serviceWorker.register('./service-worker.js?v=1.3.0', { updateViaCache: 'none' });
      state.swRegistration.update();
    } catch (error) { console.warn('Service worker registration failed', error); }
  }

  function initialView() {
    const hash = location.hash.replace('#', '');
    if (['today', 'mine', 'schedule', 'people', 'locations'].includes(hash)) state.view = hash;
  }

  async function init() {
    initialView();
    setupEvents();
    await registerServiceWorker();
    updateBadge();
    render();
    setTimeout(() => $('#splash').classList.add('is-hidden'), matchMedia('(prefers-reduced-motion: reduce)').matches ? 80 : 850);
    if (!state.profile && !state.guest && localStorage.getItem(STORAGE.onboarding) !== '1') setTimeout(() => openOnboarding(true), 1050);
    checkReminders();
    setInterval(checkReminders, 30000);
  }

  init();
})();

// again.js: a document of the view asks for itself again, at once.
//
// The view lives at 127.0.0.1 and its accord page at localhost (the computer's
// own gesture is bound to that name). For a browser these are two sites: a
// page reached from the other one comes without its cookie, even right after
// a code gave it, and the server would say the window is not connected. The
// server then answers with this file (live/server.mjs, "asked for from the
// other name"): the same address asked again, marked, from the page itself,
// which the browser treats as the page's own navigation. What follows the "#"
// is kept (the way back to the view).

location.replace(`${location.pathname}?again=1${location.hash}`);

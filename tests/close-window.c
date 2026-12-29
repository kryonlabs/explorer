/* Send the same close request as an X11 window manager on the private display.
 */
#include <X11/Xlib.h>
#include <stdlib.h>

int main(int argc, char **argv) {
  Display *display = XOpenDisplay(NULL);
  if (!display || argc != 2)
    return 1;
  Window window = strtoul(argv[1], NULL, 10);
  XEvent event = {0};
  event.xclient.type = ClientMessage;
  event.xclient.window = window;
  event.xclient.message_type = XInternAtom(display, "WM_PROTOCOLS", False);
  event.xclient.format = 32;
  event.xclient.data.l[0] = XInternAtom(display, "WM_DELETE_WINDOW", False);
  event.xclient.data.l[1] = CurrentTime;
  int sent = XSendEvent(display, window, False, NoEventMask, &event);
  XCloseDisplay(display);
  return !sent;
}

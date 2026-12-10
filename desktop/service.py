"""Start the bundled reader service on a private loopback socket."""

import asyncio
import os
import socket

import uvicorn

from backend.main import app


class DesktopServer(uvicorn.Server):
    async def startup(self, sockets=None):
        await super().startup(sockets=sockets)
        if self.started and sockets:
            print(f"READY:{sockets[0].getsockname()[1]}", flush=True)


async def main():
    parent = os.getppid()
    with socket.socket() as listener:
        try:
            listener.bind(("127.0.0.1", 18765))
        except OSError:
            listener.bind(("127.0.0.1", 0))
        server = DesktopServer(uvicorn.Config(app, loop="asyncio", http="h11", ws="none",
                                              proxy_headers=False, access_log=False, log_level="warning"))

        async def watch_parent():
            while os.getppid() == parent:
                await asyncio.sleep(1)
            server.should_exit = True

        watcher = asyncio.create_task(watch_parent())
        try:
            await server.serve(sockets=[listener])
        finally:
            watcher.cancel()


if __name__ == "__main__":
    asyncio.run(main())

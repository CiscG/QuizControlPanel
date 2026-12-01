const WS_URL = import.meta.env.VITE_WS_URL;

export function createWebSocket(onMessage, onStatusChange) {
    const socket = new WebSocket(WS_URL);

    socket.onopen = () => {
        onStatusChange?.("connected");
    };

    socket.onmessage = event => {
        try {
            const message = JSON.parse(event.data);
            onMessage(message);
        } catch (error) {
            console.error("Mensagem WebSocket inválida:", error);
        }
    };

    socket.onerror = error => {
        console.error("Erro WebSocket:", error);
        onStatusChange?.("error");
    };

    socket.onclose = () => {
        onStatusChange?.("disconnected");
    };

    return {
        send(type, payload = {}) {
            if (socket.readyState !== WebSocket.OPEN) {
                throw new Error("WebSocket não está conectado.");
            }

            socket.send(JSON.stringify({
                type,
                payload
            }));
        },

        close() {
            socket.close();
        },

        get readyState() {
            return socket.readyState;
        }
    };
}

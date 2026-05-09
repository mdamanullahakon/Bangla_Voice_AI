import ws from "k6/ws";
import { check, sleep } from "k6";
import { Rate } from "k6/metrics";

const errorRate = new Rate("ws_errors");

export const options = {
  stages: [
    { duration: "30s", target: 20 },
    { duration: "1m", target: 50 },
    { duration: "1m", target: 0 }
  ],
  thresholds: {
    ws_errors: ["rate<0.05"]
  }
};

const WS_URL = __ENV.WS_URL || "ws://localhost:4001";

export default function () {
  const url = `${WS_URL}/ws/voice?token=${__ENV.API_KEY || "test"}`;

  const res = ws.connect(url, {}, function (socket) {
    socket.on("open", function open() {
      socket.send(JSON.stringify({ type: "ping" }));
    });

    socket.on("message", function (msg) {
      check(msg, {
        "received message": (m) => m !== null
      });
    });

    socket.on("close", function () {});

    socket.on("error", function (e) {
      errorRate.add(true);
    });

    socket.setTimeout(function () {
      socket.close();
    }, 5000);
  });

  check(res, { "status is 101": (r) => r && r.status === 101 });

  sleep(1);
}

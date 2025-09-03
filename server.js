const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const mongoose = require("mongoose");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

// --- Models ---
const ProductSchema = new mongoose.Schema({
  name: String,
  image: String,
  price: Number,
  stock: Number,
});

const AlertSchema = new mongoose.Schema({
  productId: String,
  productName: String,
  message: String,
  createdAt: { type: Date, default: Date.now },
  resolved: { type: Boolean, default: false },
  userId: String, // who reported
});

const Product = mongoose.model("Product", ProductSchema);
const Alert = mongoose.model("Alert", AlertSchema);

// --- Socket.IO Setup ---
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
});

// Map userId => socket id(s)
const userSockets = new Map();

io.on("connection", (socket) => {
  // The frontend should emit 'registerUser' after login (or on mount if anonymous use):
  socket.on("registerUser", (userId) => {
    userSockets.set(userId, socket.id);
    socket.join(userId);
  });

  socket.on("disconnect", () => {
    for (const [userId, sid] of userSockets.entries()) {
      if (sid === socket.id) userSockets.delete(userId);
    }
  });
});

// --- API Routes ---

// List all products
app.get("/api/products", async (_req, res) => {
  const products = await Product.find();
  res.json(products);
});

// Admin update stock for a product
app.put("/api/products/:id/stock", async (req, res) => {
  const { stock } = req.body;
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { stock },
      { new: true }
    );
    if (!product) return res.status(404).json({ message: "Not found" });
    io.emit("stockUpdated", product); // All users receive latest stock
    res.json(product);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// User reports missing/out-of-stock
app.post("/api/alerts", async (req, res) => {
  const { productId, productName, message, userId = "" } = req.body;
  try {
    const newAlert = await Alert.create({ productId, productName, message, userId });
    io.emit("newAlert", newAlert); // Notify all admins (if needed)
    res.json(newAlert);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Admin gets unresolved alerts
app.get("/api/alerts", async (_req, res) => {
  const alerts = await Alert.find({ resolved: false }).sort({ createdAt: -1 });
  res.json(alerts);
});

// Admin marks an alert as resolved
app.post("/api/alerts/:alertId/resolve", async (req, res) => {
  try {
    const alert = await Alert.findByIdAndUpdate(
      req.params.alertId,
      { resolved: true },
      { new: true }
    );
    if (!alert) return res.status(404).json({ message: "Alert not found" });
    // Notify original user only if userId is present
    if (alert.userId) {
      io.to(alert.userId).emit("reportResolved", {
        productId: alert.productId,
        message: `Your report for ${alert.productName} was resolved by the admin.`,
      });
    } else {
      // If user is anonymous or no userId, broadcast
      io.emit("reportResolved", {
        productId: alert.productId,
        message: `A missing report for ${alert.productName} has been resolved.`,
      });
    }
    io.emit("alertResolved", alert._id); // Update admin views/UI
    res.json({ success: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// --- MongoDB/Server Startup ---
mongoose.connect("mongodb://localhost:27017/ecom")
  .then(() => {
    server.listen(5000, () => {
      console.log("Server and socket.io running on http://localhost:5000");
    });
  })
  .catch((e) => console.log("MongoDB connect error", e));

const mongoose = require("mongoose");
mongoose.connect("mongodb://localhost:27017/ecom");
const Product = mongoose.model("Product", new mongoose.Schema({
  name: String, price: Number, stock: Number, image: String
}));
Product.insertMany([
  { name: "Laptop", price: 80000, stock: 10, image: "https://via.placeholder.com/150" },
  { name: "Mobile", price: 40000, stock: 0, image: "https://via.placeholder.com/150" },
  { name: "Headphones", price: 2000, stock: 5, image: "https://via.placeholder.com/150" }
]).then(() => {
  console.log("Seeded!");
  mongoose.disconnect();
});

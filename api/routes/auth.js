const express = require('express');
const router = express.Router();
const db = require('../utils/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// ✅ Email format check — must be a valid @gmail.com address
const GMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@gmail\.com$/;

// ==========================================
// REGISTER / SIGN UP
// ==========================================
router.post('/register', async (req, res) => {
  // 🔥 CHANGED: Removed 'role' from req.body since public signups are only for Customers now
  const { name, email, password } = req.body; 

  try {
    // 1. Validation: Ensure fields exist
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: "All fields are required." });
    }

    // 1b. ✅ Validate email format
    if (!GMAIL_REGEX.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid Gmail address (e.g., user@gmail.com)."
      });
    }

    // 🔥 CHANGED: Hardcoded to Customer table. Hackers can no longer register as Staff.
    const table = 'Customer'; 

    // 2. Check if user exists
    const [existing] = await db.query(`SELECT * FROM ${table} WHERE email_address = ?`, [email]);
    if (existing.length > 0) {
      return res.status(400).json({ success: false, message: "Email already in use" });
    }

    // 3. 🔒 HASH THE PASSWORD
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const generatedUsername = email.split('@')[0] + Math.floor(Math.random() * 1000);

    // 4. Save to Customer table only
    await db.query(
      'INSERT INTO Customer (full_name, email_address, password, registration_date, username, contact_number) VALUES (?, ?, ?, UNIX_TIMESTAMP(), ?, ?)',
      [name, email, hashedPassword, generatedUsername, '0000000000']
    );

    res.json({ success: true, message: "User registered successfully!" });
  } catch (error) {
    console.error("DATABASE ERROR:", error.message);
    res.status(500).json({ success: false, message: "Database error during registration" });
  }
});

// ==========================================
// LOGIN
// ==========================================
router.post('/login', async (req, res) => {
  // 🔥 CHANGED: Removed 'role' from req.body
  const { email, password } = req.body; 

  try {
    if (!email || !password) {
      return res.status(400).json({ success: false, message: "Email and password are required." });
    }

    if (!GMAIL_REGEX.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid Gmail address (e.g., user@gmail.com)."
      });
    }

    let user = null;
    let role = null;
    let userId = null;

    // 1. Check Customer Table first
    const [customers] = await db.query('SELECT * FROM Customer WHERE email_address = ?', [email]);
    
    if (customers.length > 0) {
      user = customers[0];
      role = 'Customer';
      userId = user.customer_id;
    } else {
      // 2. If not found in Customer, check the Staff Table
      const [staff] = await db.query('SELECT * FROM Staff WHERE email_address = ?', [email]);
      if (staff.length > 0) {
        user = staff[0];
        role = 'Staff';
        userId = user.staff_id;
      }
    }

    // 3. If user is not found in either table
    if (!user) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }

    // 4. 🔒 COMPARE HASHED PASSWORDS
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }

    // 5. 🔒 GENERATE JWT TOKEN
    const token = jwt.sign(
      { id: userId, role: role },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    // 6. Send response with the correct role
    res.json({
      success: true,
      token: token, 
      user: {
        id: userId,
        name: user.full_name,
        email: user.email_address,
        role: role
      }
    });
  } catch (error) {
    console.error("DATABASE ERROR:", error.message);
    res.status(500).json({ success: false, message: "Database error during login" });
  }
});

module.exports = router;
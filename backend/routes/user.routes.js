const express = require("express");
const userRouter = express.Router();
const userController = require("../controller/userController");
const requireToken = require("../middleware/auth");

userRouter.get("/", requireToken, userController.getUsers);
userRouter.post("/", requireToken, userController.createUser);
userRouter.put("/:id/assignment", requireToken, userController.assignUser);
userRouter.delete("/:id", requireToken, userController.deleteUser);

module.exports = userRouter;

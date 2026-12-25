const { handler, init } = require("../server");

let ready;

module.exports = async (req, res) => {
  ready ||= init();
  await ready;
  return handler(req, res);
};

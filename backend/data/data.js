const chats = [
  {
    isGroupChat: false,
    users: [
      {
        name: "John Doe",
        email: "john@example.com",
      },
      {
        name: "Alex",
        email: "alex@gmail.com",
      },
    ],
    _id: "0274",
    chatName: "John Doe",
  },
  {
    isGroupChat: false,
    users: [
      {
        name: "Guest User",
        email: "guest@gmial.com",
      },
      {
        name: "Alex",
        email: "alex@gmail.com",
      },
    ],
    _id: "0275",
    chatName: "Guest User",
  },
  {
    isGroupChat: true,
    users: [
      {
        name: "Admin",
        email: "admin@example.com",
      },
      {
        name: "Team Lead",
        email: "lead@example.com",
      },
      {
        name: "Developer",
        email: "dev@example.com",
      },
    ],
    _id: "0276",
    chatName: "Team Chat",
  },
  {
    isGroupChat: false,
    users: [
      {
        name: "Sara Smith",
        email: "sara@example.com",
      },
      {
        name: "Daniel Roy",
        email: "daniel@example.com",
      },
    ],
    _id: "0277",
    chatName: "Sara Smith",
  },
];

module.exports = { chats };

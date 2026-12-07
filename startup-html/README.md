# Fish Tracker

[My Notes](notes.md)

> [!NOTE]
> This is a template for your startup application. You must modify this `README.md` file for each phase of your development. You only need to fill in the section for each deliverable when that deliverable is submitted in Canvas. Without completing the section for a deliverable, the TA will not know what to look for when grading your submission. Feel free to add additional information to each deliverable description, but make sure you at least have the list of rubric items and a description of what you did for each item.

> [!NOTE]
> If you are not familiar with Markdown then you should review the [documentation](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax) before continuing.

### Elevator pitch

All fisherman love to brag about some of the things that they have caught. Some of them even like to tell tall tales about experiences that they've had. The Fish Tracker App allows you to stay connected with all your fishing buddies by giving you the oppurtunity to share images and posts about the things that you've caught. It also gives you access to a map of all your local fishing spots.

### Design

![Design image](public/design.jpeg)

This image describes the three different pages that I am going to have for my startup. The first one shows the login page that users will use to log in to their account. The next one shows the page with a map that will allow users to view fishing spots in their local areas. The last page is where users will post their catches and view some of the things that other people caught. 



### Key features

- Secure Login
- Ability to view other people's catches
- Ability to post your own catch
- Map showing most popular fishing spots

### Technologies

I am going to use the required technologies in the following ways.

- **HTML** - Uses correct HTML structure for application. 3 Pages(One for login, one for posting, and one for viewing the map).
- **CSS** - Styling that works on all screen sizes and looks good.
- **React** - Allows user to interact with all the different key features stated above
- **Service** - Retrieving recent catches and submitting catches. I will use a third party API by requesting a map such as google or apple maps to show local fishing locations.
- **DB/Login** - I will use a database to store login information as well as all the different information that people post onto the app.
- **WebSocket** - As people post their catches, it will be shown to other users

## 🚀 Specification Deliverable

> [!NOTE]
> Fill in this sections as the submission artifact for this deliverable. You can refer to this [example](https://github.com/webprogramming260/startup-example/blob/main/README.md) for inspiration.

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Git commit requirement)
- [x] Proper use of Markdown
- [x] A concise and compelling elevator pitch
- [x] Description of key features
- [x] Description of how you will use each technology including your 3rd party API and use of WebSocket
- [x] One or more rough sketches of your application. Images must be embedded in this file using Markdown image references.

## 🚀 AWS deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] **Rented EC2 server** - I got a t3.nano
- [x] **Leased domain name** - webdev260.click is mine
- [x] **Server accessible** from my domain: [https://webdev260.click](https://webdev260.click) - This link will show you that it works

## 🚀 HTML deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **HTML pages** - I have 4 html pages: index.html, account.html, chat.html, and map.html
- [x] **Proper HTML element usage** - I used html syntax correctly
- [x] **Links** - All the pages are linked to one another along with the link to my GitHub in the footer
- [x] **Text** - Each page has text describing what it is
- [x] **3rd party API placeholder** - I have a placeholder for where I will put a map one day using a 3rd party API.
- [x] **Images** - I put a logo on the login page of my website and put a placeholder image where the future map will be.
- [x] **Login placeholder** - There is a login page and a page to create an account
- [x] **DB data placeholder** - There is a place where you can login which will store your data in a a database
- [x] **WebSocket placeholder** - There is a placeholder for a live chat

## 🚀 CSS deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Visually appealing colors and layout. No overflowing elements.** - Looks good and all the webpages match
- [x] **Use of a CSS framework** - I used Bootstrap
- [x] **All visual elements styled using CSS** - Everything is CSS
- [x] **Responsive to window resizing using flexbox and/or grid display** - Looks good on all devices
- [x] **Use of a imported font** - I used Bebas Neue on some of the text
- [x] **Use of different types of selectors including element, class, ID, and pseudo selectors** - I used all of them.

## 🚀 React part 1: Routing deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Bundled using Vite** - I installed Vite in my startup folder
- [x] **Components** - I have a component for login, chat, account, and map
- [x] **Router** - There is routing between all of my components

## 🚀 React part 2: Reactivity deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **All functionality implemented or mocked out** - Everything is working. Login data is stored in local storage(for now). Local storage is also used for the chat(for now).
- [x] **Hooks** - I used useState for the login, search bar, and chat. I also used useNavigate on the account creation page.

## 🚀 Service deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Node.js/Express HTTP service** - Done
- [x] **Static middleware for frontend** - Done
- [x] **Calls to third party endpoints** - Calls weather service and google maps
- [x] **Backend service endpoints** - Endpoints for logging in and adding popular spots
- [x] **Frontend calls service endpoints** - Used fetch function
- [x] **Supports registration, login, logout, and restricted endpoint** - Lgin and logout all work properly
- [x] **Uses BCrypt to hash passwords** - Passwords are hashed using BCrypt

## 🚀 DB deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Stores data in MongoDB** - Stores saved spots along with chat messages inside MongoDB
- [x] **Stores credentials in MongoDB** - Stores username, password, and emails inside MongoDB

## 🚀 WebSocket deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [ ] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [ ] **Backend listens for WebSocket connection** - I did not complete this part of the deliverable.
- [ ] **Frontend makes WebSocket connection** - I did not complete this part of the deliverable.
- [ ] **Data sent over WebSocket connection** - I did not complete this part of the deliverable.
- [ ] **WebSocket data displayed** - I did not complete this part of the deliverable.
- [ ] **Application is fully functional** - I did not complete this part of the deliverable.

## Frontend testing

Run `npm test` from this directory to execute the Playwright tests in Chromium. The tests cover protected routes, account creation and validation, chat messaging, and searching and adding fishing spots. API responses are mocked, so the frontend tests do not require the backend, a database, or external map services.

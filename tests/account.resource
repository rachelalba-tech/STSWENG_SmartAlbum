*** Settings ***
Documentation     Extra keywords for the login, sign-up, album-rule and analysis tests (MCO4 #2, #3, #7 to #11).
Resource          album.resource

*** Variables ***
${LOGIN_ERROR_TEXT}       Incorrect username or password
${ACCOUNT_EXISTS_TEXT}    already exists
${DUPLICATE_ALBUM_TEXT}   already exists
${REMOVE_OK_TEXT}         successfully removed from the album
${NO_PHOTOS_TEXT}         upload photos first
${NEW_USER_PASSWORD}      QaTest1234
${SIGN_IN_BTN}            css:.login-form button[type="submit"]
${SIGN_UP_LINK}           xpath://a[@href='#/signup']

*** Keywords ***
Open Logged Out
    [Documentation]    Local-only browser like Open Smart Album, but stays on the login page.
    ${local}=    Evaluate    urllib.parse.urlparse($ALBUMS_URL).hostname in ('localhost', '127.0.0.1')    modules=urllib.parse
    Should Be True    ${local}    Browser tests require an isolated loopback server.
    # The extra flags stop Chrome from slowing itself down when the computer is busy.
    Open Browser    ${ALBUMS_URL}    ${BROWSER}    options=add_argument("--no-sandbox");add_argument("--disable-dev-shm-usage");add_argument("--disable-renderer-backgrounding");add_argument("--disable-background-timer-throttling");add_argument("--disable-backgrounding-occluded-windows")
    Set Window Size    1280    900
    Set Selenium Timeout    10s
    Wait Until Element Is Visible    id:login-username

Go To Login Page
    Go To    ${ALBUMS_URL}/#/
    Reload Page
    Wait Until Element Is Visible    id:login-username

Log Out If Logged In
    ${in}=    Run Keyword And Return Status    Page Should Contain Button    Log out
    IF    ${in}
        # Retry: on a busy machine a click can occasionally be lost.
        Wait Until Keyword Succeeds    3x    1s    Click Log Out And Wait
    END

Log In With
    [Arguments]    ${user}    ${password}
    Input Text    id:login-username    ${user}
    Input Password    id:login-password    ${password}
    Click Button    ${SIGN_IN_BTN}

Unique Email
    ${id}=    Evaluate    uuid.uuid4().hex[:10]    modules=uuid
    RETURN    qa${id}@example.com

Sign Up
    [Arguments]    ${name}    ${email}    ${password}
    Click Element    ${SIGN_UP_LINK}
    Wait Until Element Is Visible    id:signup-name
    Input Text    id:signup-name    ${name}
    Input Text    id:signup-email    ${email}
    Input Password    id:signup-password    ${password}
    Click Button    css:form button[type="submit"]

Try To Create Duplicate
    [Arguments]    ${name}
    Open Create Album Dialog
    Input Text    ${NAME_INPUT}    ${name}
    Click Button    ${CREATE_BTN}
    Wait Until Page Contains    ${DUPLICATE_ALBUM_TEXT}

Click Log Out And Wait
    ${out}=    Run Keyword And Return Status    Element Should Be Visible    id:login-username
    IF    not ${out}    Click Button    Log out
    ${out}=    Run Keyword And Return Status    Wait Until Element Is Visible    id:login-username    timeout=3s
    # If the browser ignored the mouse click, click through JavaScript instead.
    IF    not ${out}    Execute Javascript    [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Log out')?.click();
    Wait Until Element Is Visible    id:login-username    timeout=5s

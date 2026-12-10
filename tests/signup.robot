*** Settings ***
Documentation     testplan 10 (sign-up success) and 11 (duplicate sign-up).
...               Sign-up shares the server's login limit (20 attempts a minute), so the edge cases
...               check the "Account created" notice instead of logging in every time.
Resource          account.resource
Suite Setup       Start With A Fresh Attempt Limit
Suite Teardown    Close All Browsers
Test Setup        Go To Login Page
Test Teardown     Run Keyword If Test Failed    Capture Page Screenshot

*** Variables ***
${ACCOUNT_CREATED_TEXT}    Account created

*** Test Cases ***
User Successfully Creates A New Account
    [Tags]    TC10
    ${email}=    Unique Email
    Sign Up    QA Tester    ${email}    ${NEW_USER_PASSWORD}
    Should Be Back On Login With Notice
    # Prove the account was saved by signing in with it.
    Log In With    ${email}    ${NEW_USER_PASSWORD}
    Wait Until Page Contains    Photo albums
    [Teardown]    Log Out If Logged In

Sign Up Edge Case Shortest Allowed Password
    [Tags]    TC10    edge-case
    ${email}=    Unique Email
    Sign Up    QA Tester    ${email}    Abcd123!
    Should Be Back On Login With Notice

Sign Up Edge Case Longest Allowed Password
    [Tags]    TC10    edge-case
    ${email}=    Unique Email
    ${password}=    Evaluate    'a' * 1024
    Sign Up    QA Tester    ${email}    ${password}
    Should Be Back On Login With Notice

Sign Up Edge Case Password With Special Characters
    [Tags]    TC10    edge-case
    ${email}=    Unique Email
    Sign Up    QA Tester    ${email}    P@ss w0rd!#$%^&*()
    Should Be Back On Login With Notice

Sign Up Edge Case Password Too Short Is Rejected
    [Tags]    TC10    edge-case
    ${email}=    Unique Email
    Sign Up    QA Tester    ${email}    Abc123!
    # The password box has minlength=8 so the browser itself blocks the form
    ${valid}=    Execute Javascript    return document.getElementById('signup-password').checkValidity();
    Should Not Be True    ${valid}    A 7-character password should be blocked.
    Sleep    1s
    Page Should Contain Element    id:signup-password
    Page Should Not Contain    ${ACCOUNT_CREATED_TEXT}

User Unsuccessfully Creates A Duplicate Account
    [Tags]    TC11
    ${email}=    Unique Email
    Sign Up    QA Tester    ${email}    ${NEW_USER_PASSWORD}
    Should Be Back On Login With Notice
    Sign Up    QA Tester Again    ${email}    ${NEW_USER_PASSWORD}A
    Wait Until Page Contains    ${ACCOUNT_EXISTS_TEXT}
    # The original account must be unchanged so the second password fails but the first works
    Go To Login Page
    Log In With    ${email}    ${NEW_USER_PASSWORD}A
    Wait Until Page Contains    ${LOGIN_ERROR_TEXT}
    Log In With    ${email}    ${NEW_USER_PASSWORD}
    Wait Until Page Contains    Photo albums
    [Teardown]    Log Out If Logged In

Duplicate Sign Up Edge Case Different Letter Case
    [Tags]    TC11    edge-case
    ${email}=    Unique Email
    Sign Up    QA Tester    ${email}    ${NEW_USER_PASSWORD}
    Should Be Back On Login With Notice
    ${upper}=    Evaluate    $email.upper()
    Sign Up    QA Tester Again    ${upper}    ${NEW_USER_PASSWORD}
    Wait Until Page Contains    ${ACCOUNT_EXISTS_TEXT}

Duplicate Sign Up Sends The User To The Login Page
    [Tags]    TC11    known-bug
    ${email}=    Unique Email
    Sign Up    QA Tester    ${email}    ${NEW_USER_PASSWORD}
    Should Be Back On Login With Notice
    Sign Up    QA Tester Again    ${email}    ${NEW_USER_PASSWORD}
    Wait Until Page Contains    ${ACCOUNT_EXISTS_TEXT}
    Wait Until Element Is Visible    id:login-username

*** Keywords ***
Start With A Fresh Attempt Limit
    [Documentation]    The server allows 20 login/sign-up attempts per minute. The suites before this one
    ...                also sign in, so wait for the counter to reset before this suite's ~13 attempts.
    Sleep    61s
    Open Logged Out

Should Be Back On Login With Notice
    Wait Until Element Is Visible    id:login-username
    Wait Until Page Contains    ${ACCOUNT_CREATED_TEXT}

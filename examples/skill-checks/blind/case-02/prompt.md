# Loan requests

Show the deployment team what runs separately inside Library Loans. Reader Web is a separate React app. Loan API is a Node.js service. Loan Store is PostgreSQL. Reader Web requests a loan from Loan API over HTTPS. Loan API records the loan in Loan Store over SQL. Explain what each unit owns and where the system boundary is.
